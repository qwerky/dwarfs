resources = {
		foundMountain: false,
		
		stuff: {
			food: 0.00,
			stone: 0.00,
			research: 0.00,
			coal: 0.00,
			copperore: 0.00,
			copper: 0.00
		},
		
		//Shows each resource's amount, and if given this tick's changes, its rate per second
		renderPanel: function(delta) {
			for (var prop in resources.stuff) {
				var td = $("td#resource-" + prop);
				td.text(resources.formatAmount(resources.stuff[prop]));
				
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
				return Math.floor(n).toLocaleString("en-US");
			}
			return (Math.floor(n * 10) / 10).toFixed(1);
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
				

				var foodAvailThisTick = resources.stuff.food + foodProduced;
				
				//If not enough food to go around
				if (foodEaten > foodAvailThisTick) {
					var d = dwarfs.goForaging();
					logEvent(d.name + " starts foraging");
				}
			} while (foodEaten > foodAvailThisTick);
			delta["food"] = foodProduced - foodEaten;
			
			//Digging and tinkering
			for (var i=0; i<others.length; i++) {
				var d = others[i];
				
				if (d.job == null) {
					continue;
				} else if (d.job == "digging") {
					
					var digAmt = constants.baseDig * tools.getToolBonus(d.tool, "digging");
					delta["stone"] += digAmt;
					
					if (research.ideas.mining.researched) {
						var copperOreAmt = constants.baseOre * tools.getToolBonus(d.tool, "mining");
						delta["copperore"] += copperOreAmt;
					}
					
					if (kingdom.buildings[2].owned > 0) {
						var coalAmt = constants.baseOre * tools.getToolBonus(d.tool, "mining");
						delta["coal"] += coalAmt;
					}
						
				} else if (d.job == "tinkering") {
					
					var researchAmt = constants.baseResearch * tools.getToolBonus(d.tool, "tinkering");
					delta["research"] += researchAmt;
						
				}
			}
			
			//Smelting; have to work this out after we've figured out the ore/coal delta
			
			//This is the total amount of smelting we can do per tick, over all ores.
			var smeltPower = dwarfs.jobs.smelting * constants.baseSmelt;
			
			//Can't smelt more than we have the resources for
			var copperAmt = Math.min.apply(Math, [smeltPower, resources.stuff.copperore, resources.stuff.coal]);
			
			delta["coal"] -= copperAmt;
			delta["copperore"] -= copperAmt;
			delta["copper"] += copperAmt;
			
			for (var prop in delta) {
				resources.stuff[prop] += delta[prop];
			}
			
			// Unlock kingdom and stone once enough food has been foraged
			if (resources.stuff.food > 20 && !resources.foundMountain) {
				resources.foundMountain = true;
				resources.revealMountain();
				logEvent("You come across a rocky mountain. Looks like a nice place to start digging.");
			}
			
			resources.renderPanel(delta);
			research.renderPanel();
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