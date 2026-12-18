furnishings = {
		//Upgrades to buildings, bought once each on the Furnishings tab. Unlocked by the Furnishings research.
		//An upgrade's action() runs when it's bought, and again for every bought upgrade when a save is loaded,
		//so it must be safe to repeat (eg show things, unlock things; never add to a count).
		//purchaseMessage (and optionally purchaseColour) is logged once, when it's bought
		upgrades: {
			stonebunks: {
				key: "stonebunks",
				purchased: false,
				visible: false,
				cost: {
					stone: 400
				},
				name: "Stone Bunks",
				description: "Carve proper beds into the walls of the quarters",
				bonustooltip: "Each Quarters building can now house two dwarfs",
				purchaseMessage: "A lot of dwarfs are about to descend on you, hope you have plenty of food for them.",
				purchaseColour: "warning",
				action: function() {
					kingdom.get("quarters").populationCapacity = 2;
					dwarfs.calculateCapacity();
				}
			}
		},

		renderPanel: function() {
			$("div#furnishings-items").children().each(function() {
				var key = $(this).data("upgrade");
				var upgrade = furnishings.upgrades[key];
				resources.showCostState($(this), upgrade.cost, furnishings.canAfford(upgrade), resources.costProgress(upgrade.cost));
			});
		},

		canAfford: function(upgrade) {
			for (var prop in upgrade.cost) {
				if (resources.stuff[prop] < upgrade.cost[prop]) {
					return false;
				}
			}
			return true;
		},

		purchase: function(upgrade) {
			if (!furnishings.canAfford(upgrade)) {
				return false;
			}
			for (var prop in upgrade.cost) {
				resources.stuff[prop] -= upgrade.cost[prop];
			}
			upgrade.purchased = true;
			upgrade.action();
			//Logged here rather than in action(), which runs again on every load
			if (upgrade.purchaseMessage) {
				logEvent(upgrade.purchaseMessage, upgrade.purchaseColour);
			}
			renderPanels();
			return true;
		},

		//Shows the Furnishings tab on the kingdom panel. Safe to repeat; also used when loading a save
		reveal: function() {
			$("a.tab-header[data-tab='furnishings-panel']").removeClass("hidden");
		},

		//Adds an upgrade to the furnishings panel. Upgrades are always listed in the order they're defined above,
		//whatever order they're unlocked in, so the list doesn't reorder when a save is loaded
		unlock: function(upgrade) {
			if (!upgrade.purchased && !upgrade.visible) {
				var div = $('<div data-upgrade="' + upgrade.key + '" class="furnishing no-select">' + upgrade.name + '</div>');
				var order = Object.keys(furnishings.upgrades);
				var position = order.indexOf(upgrade.key);
				var after = $("div#furnishings-items").children().filter(function() {
					return order.indexOf($(this).data("upgrade")) > position;
				}).first();
				if (after.length) {
					div.insertBefore(after);
				} else {
					$("div#furnishings-items").append(div);
				}
				upgrade.visible = true;
			}
		},

		//Sets the content of the furnishings tooltip
		setToolTipContent: function(upgrade, tooltip) {
			tooltip.html("<span>" + upgrade.description + "</span><br/>");
			tooltip.append("<span class='dark-grey smaller'>" + upgrade.bonustooltip + "</span><hr/>");
			for (var prop in upgrade.cost) {
				tooltip.append(resources.costLine(upgrade.cost, prop, upgrade.cost[prop]) + "<br/>");
			}
			tooltip.append(resources.storageNote(upgrade.cost));
			tooltip.removeClass("hidden");
		}
};

$(document).ready(function() {
	//Handle upgrade click
	$("div#furnishings-items").on("click", "div", function() {
		var key = $(this).data("upgrade");
		var upgrade = furnishings.upgrades[key];
		if (furnishings.purchase(upgrade)) {
			$(this).addClass("hidden");
			$("div#furnishings-tooltip").addClass("hidden");
		}
	});

	//Show tooltip for upgrade
	$("div#furnishings-items").on("mouseenter", "div", function() {
		var key = $(this).data("upgrade");
		var upgrade = furnishings.upgrades[key];
		var offset = $(this).offset();
		var tooltip = $("div#furnishings-tooltip");
		furnishings.setToolTipContent(upgrade, tooltip);
		tooltip.offset({top: offset.top + 50, left: offset.left - 10});
	});

	//Hide tooltip for upgrade
	$("div#furnishings-items").on("mouseleave", "div", function() {
		$("div#furnishings-tooltip").addClass("hidden");
	});
});
