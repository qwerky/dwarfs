//One namespaced key for the whole save. Pages on the same github.io site share localStorage, so generic keys could clash.
var SAVE_KEY = "dwarfs.save";
var SAVE_BACKUP_KEY = "dwarfs.save.backup";
var SAVE_BROKEN_KEY = "dwarfs.save.broken";	//a save that failed to load is moved here, so it's not lost

//Increase this whenever the shape of the save changes, and add a migration step to load()
var SAVE_VERSION = 1;

game = {
		//Builds a plain object holding only game state. Definitions (names, base costs, tooltips),
		//functions and UI are never saved. Anything that can be worked out from this state is left out too:
		// - job counts and citizen total come from the residents
		// - job workspace and dwarf capacity come from the number of buildings owned (and furnishings bought)
		// - building costs and space are the base values escalated by the number owned
		// - tools in use come from the residents' tools
		// - unlocked jobs, resources and tabs come from buildings owned and research done
		getState: function() {
			var state = {
				version: SAVE_VERSION,
				savedAt: Date.now(),

				dwarfs: {
					residents: []
				},

				resources: {
					foundMountain: resources.foundMountain,
					stuff: {},
					limits: {}
				},

				kingdom: {
					sizeUsed: kingdom.sizeUsed,
					freeSpace: kingdom.freeSpace,
					orderUnlocked: kingdom.orderUnlocked,
					buildings: {}
				},

				research: {},

				furnishings: {},

				manufacturing: {
					stock: {},
					queue: []
				}
			};

			for (var i=0; i<dwarfs.residents.length; i++) {
				var d = dwarfs.residents[i];
				state.dwarfs.residents.push({
					name: d.name,
					job: d.job,
					tool: d.tool
				});
			}

			for (var prop in resources.stuff) {
				state.resources.stuff[prop] = resources.stuff[prop];
			}
			
			for (var prop in resources.limits) {
				state.resources.limits[prop] = resources.limits[prop];
			}

			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				state.kingdom.buildings[b.key] = {
					owned: b.owned,
					appeared: b.appeared,
					unlocked: b.unlocked
				};
			}

			for (var prop in research.ideas) {
				var idea = research.ideas[prop];
				state.research[prop] = {
					researched: idea.researched,
					visible: idea.visible
				};
			}

			for (var prop in furnishings.upgrades) {
				var upgrade = furnishings.upgrades[prop];
				state.furnishings[prop] = {
					purchased: upgrade.purchased,
					visible: upgrade.visible
				};
			}

			for (var prop in manufacturing.stock) {
				state.manufacturing.stock[prop] = manufacturing.stock[prop];
			}

			for (var i=0; i<manufacturing.queue.length; i++) {
				var job = manufacturing.queue[i];
				state.manufacturing.queue.push({
					recipe: job.recipe,
					elapsed: job.elapsed
				});
			}

			return state;
		},

		//Puts a saved state into the game. Only call this on a freshly loaded page: it assumes
		//everything else (building prices, unlocks, the HTML) is still at its starting values.
		//Anything missing from the save keeps its starting value, and anything the game no longer has is ignored,
		//so saves keep working when things are added or removed.
		applyState: function(state) {
			var num = function(value, fallback) {
				return (typeof value === "number" && isFinite(value)) ? value : fallback;
			};
			
			//Resources
			resources.foundMountain = state.resources.foundMountain === true;
			for (var prop in resources.stuff) {
				resources.stuff[prop] = num(state.resources.stuff[prop], resources.stuff[prop]);
			}
			//Storage limits. Saves from before limits existed, or missing one, keep the starting limit
			var savedLimits = state.resources.limits || {};
			for (var prop in resources.limits) {
				resources.limits[prop] = num(savedLimits[prop], resources.limits[prop]);
			}
			
			//Buildings, with prices escalated for the number owned
			kingdom.sizeUsed = num(state.kingdom.sizeUsed, 0);
			kingdom.freeSpace = num(state.kingdom.freeSpace, 0);
			//Order. Saves from before order existed load with it locked; it unlocks on the next tick if the population is big enough.
			//The value itself isn't saved: it's calculated once the dwarfs are loaded, below
			kingdom.orderUnlocked = state.kingdom.orderUnlocked === true;
			if (kingdom.orderUnlocked) {
				kingdom.revealOrder();
			}
			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				var saved = state.kingdom.buildings[b.key];
				if (saved) {
					b.owned = num(saved.owned, 0);
					b.appeared = saved.appeared === true;
					b.unlocked = saved.unlocked === true || b.unlocked;
				}
				kingdom.updatePrice(b);
			}
			
			//Dwarfs. Job counts and workspace are worked out from the residents and buildings
			dwarfs.residents = [];
			for (var i=0; i<state.dwarfs.residents.length; i++) {
				var r = state.dwarfs.residents[i];
				var d = new Dwarf();
				if (typeof r.name === "string") {
					d.name = r.name;
				}
				d.job = dwarfs.jobs.hasOwnProperty(r.job) ? r.job : null;
				d.tool = manufacturing.recipes.hasOwnProperty(r.tool) ? r.tool : null;
				dwarfs.residents.push(d);
			}
			dwarfs.citizens = dwarfs.residents.length;
			dwarfs.recountJobs();
			dwarfs.calculateWorkspace();
			dwarfs.calculateCapacity();	//furnishings that change it recalculate it again once they're re-run, below
			tools.recountAssigned();
			kingdom.calculateOrder();
			
			//Unlocks. Rather than saving what's been unlocked, re-run the effects that unlocked it.
			//Mark what's been researched first, so these don't put already-researched ideas back in the research list
			for (var prop in research.ideas) {
				var saved = state.research[prop];
				research.ideas[prop].researched = (saved && saved.researched === true) || false;
			}
			//Same for furnishings, so research doesn't put bought upgrades back in their list. Saves from before furnishings have none
			var savedFurnishings = state.furnishings || {};
			for (var prop in furnishings.upgrades) {
				var saved = savedFurnishings[prop];
				furnishings.upgrades[prop].purchased = (saved && saved.purchased === true) || false;
			}
			if (resources.foundMountain) {
				resources.revealMountain();
			}
			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				if (b.owned > 0 && b.unlocks) {
					b.unlocks();
				}
			}
			for (var prop in research.ideas) {
				var idea = research.ideas[prop];
				if (idea.researched) {
					idea.action();
				}
			}
			//Restore which ideas have been seen. Ones not yet researched go back in the research list
			for (var prop in research.ideas) {
				var idea = research.ideas[prop];
				var saved = state.research[prop];
				if (saved && saved.visible === true) {
					if (idea.researched) {
						idea.visible = true;
					} else {
						research.unlock(idea);
					}
				}
			}
			//Furnishings: re-run bought upgrades, and put unbought ones that had been seen back in the list
			for (var prop in furnishings.upgrades) {
				var upgrade = furnishings.upgrades[prop];
				var saved = savedFurnishings[prop];
				if (upgrade.purchased) {
					upgrade.action();
					upgrade.visible = true;
				} else if (saved && saved.visible === true) {
					furnishings.unlock(upgrade);
				}
			}
			//Saves from before Organisation existed may have order unlocked without it showing. Does nothing if it's already listed or researched
			if (kingdom.orderUnlocked) {
				research.unlock(research.ideas.organisation);
			}
			
			//Building list, now that research has finished unlocking things
			$("div#kingdom-buildings").empty();
			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				if (b.appeared) {
					kingdom.show(b.name, i);
				}
			}
			
			//Smithing. Research has already unlocked the recipes, so just fill in stock and the queue
			for (var prop in manufacturing.stock) {
				manufacturing.stock[prop] = num(state.manufacturing.stock[prop], 0);
			}
			manufacturing.queue = [];
			for (var i=0; i<state.manufacturing.queue.length; i++) {
				var job = state.manufacturing.queue[i];
				if (manufacturing.recipes.hasOwnProperty(job.recipe)) {
					manufacturing.queue.push({
						recipe: job.recipe,
						elapsed: num(job.elapsed, 0)
					});
				}
			}
			manufacturing.renderQueue();
		}
};

function autosave() {
	if (save()) {
		$("span#autosave").show();
		$("span#autosave").fadeOut("slow");
	}
}

//Set when the game is wiped, to stop it being saved again
var gameWiped = false;

//Cheat: deletes the save, its backup and any broken save, then reloads the page to start a new game
function wipeGame() {
	if (!confirm("Wipe this game and its saves, and start again?")) {
		return;
	}
	gameWiped = true;
	localStorage.removeItem(SAVE_KEY);
	localStorage.removeItem(SAVE_BACKUP_KEY);
	localStorage.removeItem(SAVE_BROKEN_KEY);
	location.reload();
}

//Writes the game state to localStorage, keeping the previous save as a backup.
//Returns true if the save worked.
function save() {
	//Once the game's been wiped, don't let anything (eg autosave) write it back before the page reloads
	if (gameWiped) {
		return false;
	}
	
	try {
		var json = JSON.stringify(game.getState());

		var previous = localStorage.getItem(SAVE_KEY);
		if (previous !== null) {
			localStorage.setItem(SAVE_BACKUP_KEY, previous);
		}

		localStorage.setItem(SAVE_KEY, json);
		return true;
	} catch (e) {
		//Storage can be full, disabled, or blocked (eg some private browsing modes)
		console.error("Save failed", e);
		logEvent("The game could not be saved: " + e.message);
		return false;
	}
}

//Steps that upgrade an old save to the next version. migrations[1] turns a version 1 save into version 2, and so on.
//When the save's shape changes: increase SAVE_VERSION and add a step here.
var migrations = {
};

//Upgrades a save to the current version, step by step. Throws if it can't.
function migrate(state) {
	if (state === null || typeof state !== "object" || typeof state.version !== "number") {
		throw new Error("it isn't a Dwarfs save");
	}
	if (state.version > SAVE_VERSION) {
		throw new Error("it was made by a newer version of the game");
	}
	while (state.version < SAVE_VERSION) {
		if (!migrations[state.version]) {
			throw new Error("there's no way to upgrade a version " + state.version + " save");
		}
		migrations[state.version](state);
		state.version++;
	}
	return state;
}

//Reads and upgrades the save stored under [key]. Returns null if there isn't one; throws if it's unreadable.
function readSave(key) {
	var json = localStorage.getItem(key);
	if (json === null) {
		return null;
	}
	return migrate(JSON.parse(json));
}

//Loads the saved game. Only call this once, on a freshly loaded page, before the game starts ticking.
//Returns true if a save was loaded, false if there was none (or none could be read), meaning start a new game.
function load() {
	var state = null;
	try {
		state = readSave(SAVE_KEY);
	} catch (e) {
		console.error("Load failed", e);
		
		//Keep the broken save somewhere safe, so the next save doesn't overwrite it or push it into the backup
		localStorage.setItem(SAVE_BROKEN_KEY, localStorage.getItem(SAVE_KEY));
		localStorage.removeItem(SAVE_KEY);
		
		try {
			state = readSave(SAVE_BACKUP_KEY);
			if (state !== null) {
				logEvent("Your save couldn't be loaded because " + e.message + ", so the backup from the save before it was loaded instead.");
			}
		} catch (e2) {
			console.error("Loading the backup failed", e2);
		}
		if (state === null) {
			logEvent("Your save couldn't be loaded because " + e.message + ", so a new game has started. The old save has been kept in localStorage as " + SAVE_BROKEN_KEY + ".");
			return false;
		}
	}
	
	if (state === null) {
		return false;
	}
	
	game.applyState(state);
	renderPanels();
	return true;
}

$(document).ready(function() {
	
	$("a#save").click(function(e) {
		e.preventDefault();
		save();
	});
	
	if (cheatmode) {
		$("span#wipe-cheat").removeClass("hidden");
	}
	$("a#wipe").click(function(e) {
		e.preventDefault();
		wipeGame();
	});
	
	//Going back to the last save: reload the page, which loads it on startup
	$("a#load").click(function(e) {
		e.preventDefault();
		location.reload();
	});
	
	setInterval(autosave, 180000);
});