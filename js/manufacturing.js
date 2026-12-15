manufacturing = {
		
		//List of stuff we've made
		stock: {
			
		},
		
		//Items being smithed, in the order they were queued.
		//Each entry is {recipe: recipe key, elapsed: milliseconds of work done so far}
		queue: [],

		unlock: function(recipe) {
			if (!recipe.visible) {
				$("div#smithing-recipes").append('<div data-recipe="' + recipe.key + '" class="recipe no-select">' + recipe.name + '<span class="right">0</span></div>');
				recipe.visible = true;
				manufacturing.stock[recipe.key] = 0;
			}
		},
		
		renderPanel: function() {
			//Render the plans
			$("div#smithing-recipes").children().each(function() {
				var key = $(this).data("recipe");
				var recipe = manufacturing.recipes[key];
				if (manufacturing.canAfford(recipe)) {
					$(this).removeClass("too-expensive");
					$(this).addClass("affordable");
				} else {
					$(this).removeClass("affordable");
					$(this).addClass("too-expensive");
				}
				var count = manufacturing.stock[key];
				$(this).find("span").text(count);
			});

			//Grey out the plans when every smith is busy
			var smiths = dwarfs.jobs.smithing;
			$("div.recipe").toggleClass("busy", manufacturing.queue.length >= smiths);
			$("span#numSmiths").text(smiths);

			//Update the progress bars. They shrink from full width to nothing as the item gets made
			$("div#smithing-queue").children().each(function(i) {
				var job = manufacturing.queue[i];
				if (job === undefined) {
					return;
				}
				var recipe = manufacturing.recipes[job.recipe];
				var remaining = Math.max(0, 1 - job.elapsed / recipe.time);
				var paused = i >= smiths;
				$(this).toggleClass("paused", paused);
				$(this).attr("title", paused ? "Waiting for a free smith" : "");
				$(this).find("div.smith-progress").css("width", (remaining * 100) + "%");
			});
		},

		//Rebuilds the queue's HTML from manufacturing.queue. Call whenever items are added or removed.
		renderQueue: function() {
			var queueDiv = $("div#smithing-queue");
			queueDiv.empty();
			for (var i=0; i<manufacturing.queue.length; i++) {
				var recipe = manufacturing.recipes[manufacturing.queue[i].recipe];
				var item = $("<div class='smith-item'><div class='left'>" + recipe.name + "</div></div>");
				item.append("<div class='smith-progress'></div>");
				queueDiv.append(item);
			}
			manufacturing.renderPanel();
		},

		//Advances the smithing queue by one game tick
		tick: function() {
			//Each smith works on one item, so only the first [number of smiths] items make progress
			var working = Math.min(dwarfs.jobs.smithing, manufacturing.queue.length);
			for (var i=0; i<working; i++) {
				manufacturing.queue[i].elapsed += constants.tickLength;
			}

			//Move finished items into stock
			var finished = false;
			for (var i=manufacturing.queue.length-1; i>=0; i--) {
				var job = manufacturing.queue[i];
				var recipe = manufacturing.recipes[job.recipe];
				if (job.elapsed >= recipe.time) {
					manufacturing.queue.splice(i, 1);
					manufacturing.stock[recipe.key]++;
					logEvent(recipe.name + " has been made");
					finished = true;
				}
			}

			if (finished) {
				manufacturing.renderQueue();
				tools.renderPanel();
			} else {
				manufacturing.renderPanel();
			}
		},
		
		canAfford: function(recipe) {
			for (var prop in recipe.cost) {
				var have = resources.stuff[prop];
				var need = recipe.cost[prop];
				if (have < need) {
					return false;
				}
			}
			
			return true;
		},
		
		//Makes an item 
		make: function(recipe) {
			if (!manufacturing.canAfford(recipe)) {
				return false;
			}
			
			//Only queue as many items as there are smiths to work on them
			if (manufacturing.queue.length >= dwarfs.jobs.smithing) {
				return false;
			}

			for (var prop in recipe.cost) {
				resources.stuff[prop] -= recipe.cost[prop];
			}
			manufacturing.addToQueue(recipe);
			return true;
		},

		//Adds an item to the smithing queue. It progresses in tick() while a smith is free to work on it
		addToQueue: function(recipe) {
			manufacturing.queue.push({
				recipe: recipe.key,
				elapsed: 0
			});
			manufacturing.renderQueue();
		},
		
		//Sets the content of the research tooltip
		setToolTipContent: function(recipe, tooltip) {
			tooltip.html("<span>" + recipe.description + "</span><br/>");
			tooltip.append("<span class='dark-grey smaller'>" + recipe.tooltip + "</span><hr/>");

			for (var prop in recipe.cost) {
				tooltip.append("<span>" + prop + ": " + recipe.cost[prop] + "</span><br/>");
			}
			tooltip.removeClass("hidden");
		},
		
		// All the things that can be made
		recipes: {
			copperpickaxe: {
				key: "copperpickaxe",
				visible: false,
				cost: {
					stone: 20,
					copper: 20
				},
				time: 30000,
				bonus: 1.1,
				job: "mining",
				name: "Copper Pick Axe",
				description: "..better than mining with your hands!",
				tooltip: "10% bonus to ore and coal"
			},
			coppershovel: {
				key: "coppershovel",
				visible: false,
				cost: {
					stone: 20,
					copper: 20
				},
				time: 20000,
				bonus: 1.1,
				job: "digging",
				name: "Copper Shovel",
				description: "..better than digging with your hands!",
				tooltip: "10% bonus to stone"
			},
			copperhoe: {
				key: "copperhoe",
				visible: false,
				cost: {
					stone: 20,
					copper: 20
				},
				time: 20000,
				bonus: 1.1,
				job: "farming",
				name: "Copper Hoe",
				description: "..better than farming with your hands!",
				tooltip: "10% bonus to farming"
			}
		}
};

$(document).ready(function() {
	//Handle building click
	$("div#smithing-recipes").on("click", "div", function() {
		var key = $(this).data("recipe");
		var recipe = manufacturing.recipes[key];
		manufacturing.make(recipe);
	});
	
	//Enable/Disable recipes when number of smiths changes
	//(also updates which queued items are paused waiting for a smith)
	$("tr#smith-prof td button").click(function() {
		manufacturing.renderPanel();
	});
	
	//Show tooltip for building
	$("div#smithing-recipes").on("mouseenter", "div", function() {
		var key = $(this).data("recipe");
		var recipe = manufacturing.recipes[key];
		var offset = $(this).offset();
		var tooltip = $("div#manufacturing-tooltip");
		manufacturing.setToolTipContent(recipe, tooltip);
		tooltip.offset({top: offset.top + 50, left: offset.left - 10});
	});
	
	//Hide tooltip for building
	$("div#smithing-recipes").on("mouseleave", "div", function() {
		var tooltip = $("div#manufacturing-tooltip");
		tooltip.addClass("hidden");
	});
});