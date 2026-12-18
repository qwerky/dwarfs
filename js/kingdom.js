kingdom = {
		sizeUsed: 0,
		freeSpace: 0,
		
		//Order: how organised or disorganised the colony is. Unlocked when the population reaches
		//constants.orderUnlockPopulation, when it starts at constants.orderStart
		orderUnlocked: false,
		order: 0,
		//Resource production is multiplied by this. Worked out with order, so the tick doesn't have to; 1 while order is locked
		orderMultiplier: 1,
		
		renderPanel: function() {
			//Same formatting as the resources panel
			$("td#used-space").text(resources.formatAmount(kingdom.sizeUsed));
			$("td#free-space").text(resources.formatAmount(kingdom.freeSpace));
			if (kingdom.orderUnlocked) {
				$("td#order").text(kingdom.order);
			}
			
			$("div#kingdom-buildings").children().each(function() {
				var index = $(this).data("index");
				var b = kingdom.buildings[index];
				//Free space counts towards how close it is, like the resources
				var progress = resources.costProgress(b.cost);
				if (b.spaceRequired > 0) {
					progress = Math.min(progress, kingdom.freeSpace / b.spaceRequired);
				}
				resources.showCostState($(this), b.cost, kingdom.canAfford(b), progress);
			});
		},
		
		tick: function() {
			//Free space from digging is added in resources.tick(), which runs first
			//(Order is unlocked by dwarfs.checkPopulationUnlocks(), when a dwarf arrives)

			kingdom.checkAppearances();
			kingdom.renderPanel();
		},
		
		//Starts keeping track of order, once the colony is big enough to need organising. Called by dwarfs.checkPopulationUnlocks()
		unlockOrder: function() {
			kingdom.orderUnlocked = true;
			kingdom.calculateOrder();
			kingdom.revealOrder();
			logEvent("Your mountain is turning into a small community, at some point the hustle and bustle might turn to chaos");
		},
		
		//Works out order from the current state of the colony. It isn't run every tick: call it
		//whenever something that affects order changes (eg a new dwarf arrives)
		calculateOrder: function() {
			if (!kingdom.orderUnlocked) {
				return;
			}
			var order = constants.orderStart;

			//Crowding: the more dwarfs, the harder the colony is to organise
			var extraDwarfs = Math.max(0, dwarfs.citizens - constants.orderCrowdingThreshold);
			order -= extraDwarfs * constants.orderPerExtraDwarf;

			//Busy jobs: large crews in the same job need more organising
			//(foremen reduce this, but don't help with crowding)
			for (var job in dwarfs.jobs) {
				order -= kingdom.jobOrderPenalty(job);
			}

			kingdom.order = order;
			//Order as a percentage of normal production: never below nothing, never above the cap
			kingdom.orderMultiplier = Math.max(0, Math.min(order, constants.orderProductionCap)) / 100;
		},

		//How much order a job's crew costs: some for every full group of dwarfs in it. Every foreman
		//reduces every job's penalty, but can't take any job below nothing
		jobOrderPenalty: function(job) {
			var groups = Math.floor(dwarfs.jobs[job] / constants.orderJobGroupSize);
			var supervision = dwarfs.jobs.supervising * constants.orderPerSupervisor;
			return Math.max(0, groups * constants.orderPerJobGroup - supervision);
		},

		//Shows the order row in the kingdom panel. Safe to repeat; also used when loading a save
		revealOrder: function() {
			$("tr#order-row").removeClass("hidden");
		},
		
		//Checks to see if new buildings should appear in the panel
		checkAppearances: function () {
			var arrayLength = kingdom.buildings.length;
			for (var i=0; i < arrayLength; i++) {
				var b = kingdom.buildings[i];
				if (b.owned == 0 && b.appeared == false && kingdom.shouldAppear(b)) {
					kingdom.show(b.name, i);
					b.appeared = true;
				}
			}
		},

		//Checks to see if a building should appear
		shouldAppear: function (b) {
			if (!b.unlocked) {
				return false;
			}
			if (kingdom.freeSpace < b.spaceRequired * constants.appearanceRequirements) {
				return false;
			}
			
			for (var prop in b.cost) {
				var have = resources.stuff[prop];
				var need = b.cost[prop];
				if (have < need * constants.appearanceRequirements) {
					return false;
				}
			}
			
			return true;
		},

		//Makes a building appear on the kingdom panel
		//Buildings are always listed in the order they're defined, whatever order they appear in
		show: function (name, index) {
			var qty = kingdom.buildings[index].owned;
			var div = $('<div data-index="' + index + '" class="building no-select">' + name + ' (' + qty + ')</div>');
			var after = $("div#kingdom-buildings").children().filter(function() {
				return $(this).data("index") > index;
			}).first();
			if (after.length) {
				div.insertBefore(after);
			} else {
				$("div#kingdom-buildings").append(div);
			}
		},
		
		//Building definitions. Besides its data, a building can have:
		// - jobSpace: the job it makes room for; each one owned allows one more dwarf in that job
		// - storage: amounts each one bought adds to resource limits
		// - populationCapacity: how many dwarfs each one owned houses
		// - bonustooltip: text, or a function returning it if it depends on something that can change
		// - action(): one-off effect, run once each time one is bought (not on load, so save its results)
		// - unlocks(): what owning at least one opens up. Runs on every purchase and again on load, so it must be safe to repeat
		buildings:[{
				// Living space
				key: "quarters",
				owned: 0,
				appeared: false,
				unlocked: true,
				spaceRequired: 1.0,
				cost: {
					stone: 5.0
				},
				name: "Quarters",
				tooltip: "A place for dwarves to rest their heads",
				//Worked out when shown, as furnishings can change how many dwarfs each one houses
				bonustooltip: function() {
					return "+" + this.populationCapacity + " max dwarf capacity";
				},
				populationCapacity: 1
			},{
				// Workshop
				key: "workshop",
				owned: 0,
				appeared: false,
				unlocked: true,
				spaceRequired: 2.0,
				cost: {
					stone: 7.0
				},
				name: "Tinker's Workshop",
				tooltip: "Dwarfs are forever tinkering and fiddling",
				bonustooltip: "Unlocks research",
				jobSpace: "tinkering",
				unlocks: function() {
					$("#tinker-prof").removeClass("hidden");
					$("td#resource-research").parent("tr").removeClass("hidden");
					$("a.tab-header[data-tab='research-panel']").removeClass("hidden");
					research.unlock(research.ideas.mining);
				}
			},{
				// Storage
				key: "storeroom",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 10,
				cost: {
					stone: 30,
				},
				name: "Store Room",
				tooltip: "A place to store your piles of stuff",
				bonustooltip: "Increases resource limits",
				//How much each one adds to the resource limits
				storage: {
					food: 100,
					stone: 50,
					coal: 20,
					copperore: 20,
					copper: 10
				},
				//Enough store rooms and you start running out of places to put more: time to dig down
				unlocks: function() {
					if (kingdom.get("storeroom").owned >= constants.cellarUnlockStorerooms) {
						kingdom.get("cellar").unlocked = true;
					}
				}
			},{
				// Cellar
				key: "cellar",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 15,
				cost: {
					stone: 40,
					copper: 10
				},
				name: "Cellar",
				tooltip: "A deep vaulted cellar with metal reinforced stone columns to hold up the roof.",
				bonustooltip: "Increases resource limits",
				//How much each one adds to the resource limits
				storage: {
					stone: 80,
					coal: 30,
					copperore: 30,
					copper: 20
				}
			},{
				// Library
				key: "library",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 10,
				cost: {
					stone: 30,
				},
				name: "Library",
				tooltip: "A place for your tinkerers to study and store their scrolls",
				bonustooltip: "Increases research limit",
				//How much each one adds to the resource limits
				storage: {
					research: 100
				}
			},{
				// Smelter
				key: "smelter",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 3.0,
				cost: {
					stone: 10.0
				},
				name: "Smelter",
				tooltip: "Now we're talking, lets make some metal!",
				bonustooltip: "Allows smelting, diggers produce coal",
				jobSpace: "smelting",
				unlocks: function() {
					$("#smelter-prof").removeClass("hidden");
					$("td#resource-coal").parent("tr").removeClass("hidden");
					$("td#resource-copper").parent("tr").removeClass("hidden");
				}
			},{
				// Smithy
				key: "smithy",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 6.0,
				cost: {
					stone: 50.0
				},
				name: "Smithy",
				tooltip: "A place for dwarfs to work metal into useful items.",
				bonustooltip: "Unlocks smithing profession",
				jobSpace: "smithing",
				unlocks: function() {
					$("#smith-prof").removeClass("hidden");
					$("a.tab-header[data-tab='smithing-panel']").removeClass("hidden");
				}
			},{
				// Farm
				key: "farm",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 20.0,
				cost: {
					stone: 50.0
				},
				name: "Underground Farm",
				tooltip: "Spread some mud on the cavern floor and you can cultivate all sorts of dwarven delights.",
				bonustooltip: "Allows 1 farmer",
				jobSpace: "farming"
			},{
				// Foreman's Office
				key: "foremansoffice",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 5.0,
				cost: {
					stone: 20.0
				},
				name: "Foreman's Office",
				tooltip: "Somewhere to keep the rotas and shout at people",
				bonustooltip: "Allows 1 foreman",
				jobSpace: "supervising",
				unlocks: function() {
					$("#foreman-prof").removeClass("hidden");
					research.unlock(research.ideas.jobsheets);
				}
			},{
				// Chapel
				key: "chapel",
				owned: 0,
				appeared: false,
				unlocked: false,
				spaceRequired: 15,
				cost: {
					food: 200,
					stone: 60,
					copper: 20
				},
				name: "Chapel",
				tooltip: "Dwarf spiritual guidance",
				bonustooltip: "Allows 1 preacher, increases faith limit",
				storage: {
					faith: 100
				},
				jobSpace: "preaching",
				unlocks: function() {
					$("#preacher-prof").removeClass("hidden");
					$("td#resource-faith").parent("tr").removeClass("hidden");
				}
			}
		],
		
		//Finds a building by its key. Use this rather than a position in the list, so adding or reordering buildings doesn't break anything
		get: function(key) {
			return kingdom.buildings[kingdom.indexOf(key)];
		},
		
		//A building's position in the list, by its key (-1 if there's no such building)
		indexOf: function(key) {
			for (var i=0; i<kingdom.buildings.length; i++) {
				if (kingdom.buildings[i].key == key) {
					return i;
				}
			}
			return -1;
		},
		
		//Purchases a building and sets the new escalated prices
		purchase: function (b) {
			if (!kingdom.canAfford(b)) {
				return;
			}
			
			kingdom.sizeUsed += b.spaceRequired;
			kingdom.freeSpace -= b.spaceRequired;
			for (var prop in b.cost) {
				resources.stuff[prop] -= b.cost[prop];
			}
			
			b.owned++;
			kingdom.updatePrice(b);

			//Storage buildings raise resource limits. Limits are saved, so this is only done on purchase, not on load
			for (var prop in b.storage) {
				if (resources.limits[prop] !== undefined) {
					resources.limits[prop] += b.storage[prop];
				}
			}
			if (b.action) {
				b.action();
			}
			if (b.unlocks) {
				b.unlocks();
			}
			dwarfs.calculateWorkspace();
			dwarfs.calculateCapacity();

			var tooltip = $("div#building-tooltip");
			kingdom.setToolTipContent(b, tooltip);
			
			renderPanels();
		},
		
		//Sets a building's cost and space required for the next one: its base price, escalated once for each one owned
		updatePrice: function(b) {
			var multiplier = Math.pow(constants.pricesEscalate, b.owned);
			b.spaceRequired = b.baseSpaceRequired * multiplier;
			for (var prop in b.baseCost) {
				b.cost[prop] = b.baseCost[prop] * multiplier;
			}
		},
		
		//Checks to see if a building is affordable
		canAfford: function(b) {
			if (kingdom.freeSpace < b.spaceRequired) {
				return false;
			}
			
			for (var prop in b.cost) {
				var have = resources.stuff[prop];
				var need = b.cost[prop];
				if (have < need) {
					return false;
				}
			}
			
			return true;
		},
		
		//Sets the content of the building tooltip
		setToolTipContent: function(b, tooltip) {
			tooltip.html("<span>" + b.tooltip + "</span><br/>");
			var bonus = typeof b.bonustooltip === "function" ? b.bonustooltip() : b.bonustooltip;
			tooltip.append("<span class='dark-grey smaller'>" + bonus + "</span><hr/>");
			tooltip.append("<span>space required: " + b.spaceRequired.toFixed(2) + "</span>");
			for (var prop in b.cost) {
				tooltip.append("<br/>" + resources.costLine(b.cost, prop, b.cost[prop].toFixed(2)));
			}
			var note = resources.storageNote(b.cost);
			if (note) {
				tooltip.append("<br/>" + note);
			}
			tooltip.removeClass("hidden");
		}
};

//Remember each building's starting price; the current price is always worked out from it
(function() {
	for (var i=0; i<kingdom.buildings.length; i++) {
		var b = kingdom.buildings[i];
		b.baseSpaceRequired = b.spaceRequired;
		b.baseCost = {};
		for (var prop in b.cost) {
			b.baseCost[prop] = b.cost[prop];
		}
	}
})();

$(document).ready(function() {
	//Handle building click
	$("div#kingdom-buildings").on("click", "div", function() {
		var index = $(this).data("index");
		var b = kingdom.buildings[index];
		kingdom.purchase(b);
		$(this).text(b.name + " (" + b.owned + ")");
	});
	
	//Show tooltip for building
	$("div#kingdom-buildings").on("mouseenter", "div", function() {
		var index = $(this).data("index");
		var b = kingdom.buildings[index];
		var offset = $(this).offset();
		var tooltip = $("div#building-tooltip");
		kingdom.setToolTipContent(b, tooltip);
		tooltip.offset({top: offset.top + 50, left: offset.left - 10});
	});
	
	//Hide tooltip for building
	$("div#kingdom-buildings").on("mouseleave", "div", function() {
		var tooltip = $("div#building-tooltip");
		tooltip.addClass("hidden");
	});
	
	//Handle tab clicks: swap the panel the tab is in for the one it names
	$("a.tab-header").on("click", function(e) {
		e.preventDefault();
		var tab = $(this).data("tab");
		$(this).closest("div.panel").addClass("hidden");
		$("div#" + tab).removeClass("hidden");
	});
});

