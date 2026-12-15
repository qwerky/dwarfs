manufacturing = {

		//List of stuff we've made
		stock: {

		},

		//Items being smithed, in the order they were queued.
		//Each entry is {recipe: recipe key, elapsed: milliseconds of work done so far}
		queue: [],

		//What the queue's HTML was last built for, so it's only rebuilt when that changes (see renderQueue)
		queueShape: null,

		unlock: function(recipe) {
			if (!recipe.visible) {
				$("div#smithing-recipes").append(manufacturing.planHtml(recipe));
				recipe.visible = true;
				manufacturing.stock[recipe.key] = 0;
			}
		},

		//The card for a plan. The count, cost and state are filled in by renderPanel
		planHtml: function(recipe) {
			var costs = [];
			for (var prop in recipe.cost) {
				costs.push('<span class="plan-cost" data-resource="' + prop + '"></span>');
			}
			costs.push('<span>' + manufacturing.formatTime(recipe.time) + '</span>');

			return '<div data-recipe="' + recipe.key + '" class="recipe card no-select">' +
					'<div class="card-top">' +
						'<span class="card-name">' + recipe.name + '</span>' +
						'<span class="card-count" title="How many you have"></span>' +
					'</div>' +
					'<div class="card-details">' + costs.join(' &middot; ') + '</div>' +
				'</div>';
		},

		//Formats a time in milliseconds, eg "20s" or "1m 30s"
		formatTime: function(ms) {
			var seconds = Math.ceil(ms / 1000);
			if (seconds < 60) {
				return seconds + "s";
			}
			var minutes = Math.floor(seconds / 60);
			seconds = seconds % 60;
			return minutes + "m" + (seconds > 0 ? " " + seconds + "s" : "");
		},

		renderPanel: function() {
			var smiths = dwarfs.jobs.smithing;
			var busySmiths = Math.min(smiths, manufacturing.queue.length);
			var allBusy = manufacturing.queue.length >= smiths;

			//Plans: count, cost (showing what's short) and whether they can be made right now
			$("div#smithing-recipes div.recipe").each(function() {
				var key = $(this).data("recipe");
				var recipe = manufacturing.recipes[key];
				var affordable = manufacturing.canAfford(recipe);
				$(this).toggleClass("affordable", affordable);
				$(this).toggleClass("too-expensive", !affordable);
				$(this).toggleClass("busy", allBusy);
				$(this).find("span.card-count").text("\u00d7" + manufacturing.stock[key]);

				$(this).find("span.plan-cost").each(function() {
					var res = $(this).data("resource");
					var need = recipe.cost[res];
					var have = resources.stuff[res];
					if (have < need) {
						$(this).addClass("short").text(Math.floor(have) + "/" + need + " " + res);
					} else {
						$(this).removeClass("short").text(need + " " + res);
					}
				});
			});

			if (smiths == 0) {
				$("span#plans-note").text("no smiths");
			} else if (allBusy) {
				$("span#plans-note").text("all smiths busy");
			} else {
				$("span#plans-note").text("");
			}
			$("span#smiths-busy").text(smiths == 0 ? "" : busySmiths + "/" + smiths + " smiths busy");

			//Queue: rebuild if items or smiths have changed, then update progress and time left
			var shape = smiths + ":" + manufacturing.queue.map(function(job) { return job.recipe; }).join(",");
			if (shape !== manufacturing.queueShape) {
				manufacturing.buildQueue();
				manufacturing.queueShape = shape;
			}

			$("div#smithing-queue div.smith-item").each(function(i) {
				var job = manufacturing.queue[i];
				if (job === undefined) {
					return;	//an idle smith
				}
				var recipe = manufacturing.recipes[job.recipe];
				var done = Math.min(1, job.elapsed / recipe.time);
				var paused = i >= smiths;
				$(this).toggleClass("paused", paused);
				$(this).find("span.smith-time").text(paused ? "waiting for a smith" : manufacturing.formatTime(recipe.time - job.elapsed));
				$(this).find("div.smith-progress").css("width", (done * 100) + "%");
			});
		},

		//Builds the queue's HTML: one row per queued item, then one per smith with nothing to work on.
		//Progress and time left are filled in by renderPanel
		buildQueue: function() {
			var queueDiv = $("div#smithing-queue");
			queueDiv.empty();

			var smiths = dwarfs.jobs.smithing;
			if (smiths == 0 && manufacturing.queue.length == 0) {
				queueDiv.append("<div class='smith-none'>No dwarfs are smithing. Assign some on the Dwarfs panel.</div>");
				return;
			}

			for (var i=0; i<manufacturing.queue.length; i++) {
				var recipe = manufacturing.recipes[manufacturing.queue[i].recipe];
				queueDiv.append(
					"<div class='smith-item'>" +
						"<div class='smith-top'><span>" + recipe.name + "</span><span class='smith-time'></span></div>" +
						"<div class='smith-bar'><div class='smith-progress'></div></div>" +
					"</div>");
			}

			for (var i=manufacturing.queue.length; i<smiths; i++) {
				queueDiv.append("<div class='smith-item idle'>Idle smith</div>");
			}
		},

		//Rebuilds the queue's HTML and updates the panel. Call after changing the queue
		renderQueue: function() {
			manufacturing.queueShape = null;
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

			manufacturing.renderPanel();
			if (finished) {
				tools.renderPanel();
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

		//Sets the content of the plan tooltip. Cost and time are on the card, so this is just the flavour and the bonus
		setToolTipContent: function(recipe, tooltip) {
			tooltip.html("<span>" + recipe.description + "</span><br/>");
			tooltip.append("<span class='dark-grey smaller'>" + recipe.tooltip + "</span>");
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
	//Handle plan click. Only whole cards (div.recipe), not the divs inside them
	$("div#smithing-recipes").on("click", "div.recipe", function() {
		var key = $(this).data("recipe");
		var recipe = manufacturing.recipes[key];
		manufacturing.make(recipe);
	});

	//Update plans and idle smiths when the number of smiths changes
	//(also updates which queued items are paused waiting for a smith)
	$("#smith-prof button").click(function() {
		manufacturing.renderPanel();
	});

	//Show tooltip for plan
	$("div#smithing-recipes").on("mouseenter", "div.recipe", function() {
		var key = $(this).data("recipe");
		var recipe = manufacturing.recipes[key];
		var offset = $(this).offset();
		var tooltip = $("div#manufacturing-tooltip");
		manufacturing.setToolTipContent(recipe, tooltip);
		tooltip.offset({top: offset.top + 50, left: offset.left - 10});
	});

	//Hide tooltip for plan
	$("div#smithing-recipes").on("mouseleave", "div.recipe", function() {
		var tooltip = $("div#manufacturing-tooltip");
		tooltip.addClass("hidden");
	});
});
