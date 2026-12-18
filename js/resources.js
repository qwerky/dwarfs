resources = {
		foundMountain: false,
		
		// Stores the qty of each resource owned
		stuff: {
			food: 0.00,
			stone: 0.00,
			research: 0.00,
			faith: 0,
			coal: 0.00,
			copperore: 0.00,
			copper: 0.00
		},

		// Stores the limit of how much of each resource can be stored.
		// Resources with no entry here do not have a limit.
		limits: {
			food: 100,
			stone: 50,
			research: 100,
			faith: 0,	//all faith storage comes from chapels
			coal: 20,
			copperore: 20,
			copper: 10
		},
		
		//How much more of a resource there's room to store. Infinity for resources with no limit.
		//Never negative, even if something (eg a cheat) has pushed the amount over the limit
		roomFor: function(prop) {
			var limit = resources.limits[prop];
			if (limit === undefined) {
				return Infinity;
			}
			return Math.max(0, limit - resources.stuff[prop]);
		},
		
		//Whether one resource in a cost is more than can ever be stored
		isOverLimit: function(cost, prop) {
			var limit = resources.limits[prop];
			return limit !== undefined && cost[prop] > limit;
		},

		//Whether any of a cost is more than can ever be stored, so saving up won't help until there's more storage
		anyOverLimit: function(cost) {
			for (var prop in cost) {
				if (resources.isOverLimit(cost, prop)) {
					return true;
				}
			}
			return false;
		},

		//How close you are to affording a cost, from 0 to 1, going by the resource you're furthest from
		costProgress: function(cost) {
			var progress = 1;
			for (var prop in cost) {
				if (cost[prop] > 0) {
					progress = Math.min(progress, resources.stuff[prop] / cost[prop]);
				}
			}
			return Math.max(0, progress);
		},

		//Styles a building or research button: "over-limit" if it can't be afforded until there's more storage,
		//otherwise "affordable" or "too-expensive". progress (0-1) fills the bar along a too-expensive button
		showCostState: function(el, cost, canAfford, progress) {
			var state = resources.anyOverLimit(cost) ? "over-limit" : (canAfford ? "affordable" : "too-expensive");
			el.toggleClass("affordable", state == "affordable");
			el.toggleClass("too-expensive", state == "too-expensive");
			el.toggleClass("over-limit", state == "over-limit");
			el[0].style.setProperty("--afford", progress);	//jQuery 2's css() can't set custom properties
		},

		//Tooltip HTML for one line of a cost, highlighted if it's more than can be stored
		costLine: function(cost, prop, amount) {
			var cls = resources.isOverLimit(cost, prop) ? " class='tooltip-warning'" : "";
			return "<span" + cls + ">" + prop + ": " + amount + "</span>";
		},

		//Tooltip HTML explaining which costs need more storage, or "" if none do
		storageNote: function(cost) {
			var short = [];
			for (var prop in cost) {
				if (resources.isOverLimit(cost, prop)) {
					short.push(prop + " (limit " + resources.formatLimit(resources.limits[prop]) + ")");
				}
			}
			if (short.length == 0) {
				return "";
			}
			return "<span class='tooltip-warning smaller'>Needs more storage: " + short.join(", ") + "</span>";
		},

		//Shows each resource's amount, and if given this tick's changes, its rate per second
		renderPanel: function(delta) {
			for (var prop in resources.stuff) {
				var td = $("td#resource-" + prop);
				var html = resources.formatAmount(resources.stuff[prop]);
				if (resources.limits[prop] !== undefined) {
					html += "<span class='limit'> / " + resources.formatLimit(resources.limits[prop]) + "</span>";
				}
				td.html(html);
				
				if (delta != undefined) {
					var perSecond = delta[prop] * 1000 / constants.tickLength;
					var rateTd = td.next();
					rateTd.html(resources.formatRate(perSecond));
					rateTd.toggleClass("rising", perSecond >= 0.005);
					rateTd.toggleClass("falling", perSecond <= -0.005);
				}
			}
		},
		
		//Amounts: 1 decimal place, then whole numbers with separators from 1,000, then shortened from a million (eg 1.2M)
		formatAmount: function(n) {
			var abs = Math.abs(n);
			if (abs >= 1e9) {
				return (n / 1e9).toFixed(1) + "B";
			}
			if (abs >= 1e6) {
				return (n / 1e6).toFixed(1) + "M";
			}
			//Round down, so it never looks like you have enough for something when you don't (999.96 shows as 999.9, not 1000.0)
			if (abs >= 1000) {
				return Math.floor(n).toLocaleString("en-GB");
			}
			return (Math.floor(n * 10) / 10).toFixed(1);
		},
		
		//Limits are usually whole numbers, so show them without the ".0" (50, not 50.0)
		formatLimit: function(n) {
			if (n < 1000 && n == Math.floor(n)) {
				return String(n);
			}
			return resources.formatAmount(n);
		},
		
		//Rates per second as HTML, eg "+2.7/s". Under 10 they get up to 2 decimal places so slow trickles (like smelting)
		//don't show as 0; trailing zeros are dropped ("+1.5/s", not "+1.50/s")
		formatRate: function(perSecond) {
			var abs = Math.abs(perSecond);
			if (abs < 0.005) {
				return "0/s";
			}
			var text = abs >= 1000 ? resources.formatAmount(abs) : String(parseFloat(abs.toFixed(abs >= 10 ? 1 : 2)));
			var sign = perSecond > 0 ? "+" : "&minus;";
			return sign + text + "/s";
		},
		
		tick: function() {
			
			//Create a delta for all the resource change this tick
			delta = {
				food: 0,
				stone: 0,
				research: 0,
				faith: 0,
				coal: 0,
				copperore: 0,
				copper: 0
			};
			
			var farmers = [];
			var smelters = [];
			var others = [];
			
			//Sort dwarfs into profession groups
			for (var i=0; i<dwarfs.residents.length; i++) {
				var d = dwarfs.residents[i];
				if (d.job == "farming") {
					farmers.push(d);
				} else if (d.job == "smelting") {
					smelters.push(d);
				} else {
					others.push(d);
				}
			}
			
			//Order scales everything produced (not what's eaten or used up)
			var orderMult = kingdom.orderMultiplier;

			//Food
			var foodEaten = dwarfs.citizens * constants.baseFoodEat;
			do {
				//Calculate food produced by farmers
				var foodProduced = dwarfs.jobs.foraging * constants.baseForage;
				for (var i=0; i<farmers.length; i++) {
					var d = farmers[i];
					var bonus = 1;
					if (d.tool != null) {
						var tool = manufacturing.recipes[d.tool];
						if (tool.job == "farming") {
							bonus = tool.bonus;
						}
					}
					var foodFromThisDwarf = constants.baseFarming * bonus;
					foodProduced += foodFromThisDwarf;

				}
				foodProduced *= orderMult;


				var foodAvailThisTick = resources.stuff.food + foodProduced;
				
				//If not enough food to go around
				if (foodEaten > foodAvailThisTick) {
					var d = dwarfs.goForaging();
					if (!d) {
						//Everyone who can forage already is (possible when order is low): go hungry
						break;
					}
					logEvent(d.name + " starts foraging");
				}
			} while (foodEaten > foodAvailThisTick);
			//Can't eat more food than there is
			delta["food"] = Math.max(foodProduced - foodEaten, -resources.stuff.food);
			
			//Digging and tinkering.
			//Digging also clears free space in the kingdom; it's worked out here with the other resources
			//so the diggers are only gone through once
			var spaceDug = 0;
			var hasSmelter = kingdom.get("smelter").owned > 0;	//diggers find coal once there's a smelter
			for (var i=0; i<others.length; i++) {
				var d = others[i];

				if (d.job == null) {
					continue;
				} else if (d.job == "digging") {

					var digAmt = constants.baseDig * tools.getToolBonus(d.tool, "digging") * orderMult;
					delta["stone"] += digAmt;
					spaceDug += digAmt;
					
					if (research.ideas.mining.researched) {
						var copperOreAmt = constants.baseOre * tools.getToolBonus(d.tool, "mining") * orderMult;
						delta["copperore"] += copperOreAmt;
					}
					
					if (hasSmelter) {
						var coalAmt = constants.baseOre * tools.getToolBonus(d.tool, "mining") * orderMult;
						delta["coal"] += coalAmt;
					}
						
				} else if (d.job == "tinkering") {
					
					var researchAmt = constants.baseResearch * tools.getToolBonus(d.tool, "tinkering") * orderMult;
					delta["research"] += researchAmt;

				}
			}

			//Preaching. No tools for it, so it only depends on how many preachers there are
			delta["faith"] += dwarfs.jobs.preaching * constants.baseFaith * orderMult;
			
			//Smelting; have to work this out after we've figured out the ore/coal delta
			
			//This is the total amount of smelting we can do per tick, over all ores.
			var smeltPower = dwarfs.jobs.smelting * constants.baseSmelt * orderMult;
			
			//Can't smelt more than we have the resources for, or more than there's room to store
			var copperAmt = Math.min(smeltPower, resources.stuff.copperore, resources.stuff.coal, resources.roomFor("copper"));
			
			delta["coal"] -= copperAmt;
			delta["copperore"] -= copperAmt;
			delta["copper"] += copperAmt;
			
			//Apply the changes. Gains stop at the resource's limit, and the delta is set to what was actually
			//added so the rate shown is real (a full store shows 0/s)
			for (var prop in delta) {
				if (delta[prop] > 0) {
					delta[prop] = Math.min(delta[prop], resources.roomFor(prop));
				}
				resources.stuff[prop] += delta[prop];
			}
			kingdom.freeSpace += spaceDug;
			
			//Running out of room for food or stone gives the idea of store rooms.
			//(Checks visible first, so once it's unlocked this costs almost nothing per tick)
			var storeroomIdea = research.ideas.storeroom;
			if (!storeroomIdea.visible && (resources.roomFor("food") == 0 || resources.roomFor("stone") == 0)) {
				research.unlock(storeroomIdea);
				logEvent("The mountain is getting messy and you can't keep things just laying around. Perhaps the tinkerers have an idea?");
			}

			//Running out of room for research unlocks the library straight away (no research needed).
			//It then appears in the kingdom panel once it's nearly affordable, like other buildings
			var library = kingdom.get("library");
			if (!library.unlocked && resources.roomFor("research") == 0) {
				library.unlocked = true;
				logEvent("Your tinkerers' notes are piling up in every corner. A library would give them somewhere to keep it all.");
			}
			
			// Unlock kingdom and stone once enough food has been foraged
			if (resources.stuff.food > 20 && !resources.foundMountain) {
				resources.foundMountain = true;
				resources.revealMountain();
				logEvent("You come across a rocky mountain. Looks like a nice place to start digging.");
			}
			
			resources.renderPanel(delta);
			research.renderPanel();
			furnishings.renderPanel();
			dwarfs.renderPanel();
		},

		//Shows what finding the mountain opens up. Safe to repeat; also used when loading a save
		revealMountain: function() {
			$("div#kingdom-panel").removeClass("hidden");
			$("#digging-prof").removeClass("hidden");
			$("td#resource-stone").parent("tr").removeClass("hidden");
		}
};

$(document).ready(function() {

	if (cheatmode) {
		$("button#boon").removeClass("hidden");
	}
	
	$("button#boon").click(function() {
		for (var prop in resources.stuff) {
			resources.stuff[prop] += 1000;
		};
	});

});