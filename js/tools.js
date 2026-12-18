tools = {
	
		//What tools are assigned to each job
		assigned: {
			
		},
		
		//Recounts how many of each tool are in use from the residents
		recountAssigned: function() {
			tools.assigned = {};
			for (var i=0; i<dwarfs.residents.length; i++) {
				var tool = dwarfs.residents[i].tool;
				if (tool != null) {
					tools.assigned[tool] = (tools.assigned[tool] || 0) + 1;
				}
			}
		},

		getToolBonus: function(key, job) {
			if (key == null || key == undefined) {
				return 1.0;
			}
			if (job == null || job == undefined) {
				return 1.0;
			}
			var tool = manufacturing.recipes[key];
			if (tool.job == null || tool.job == undefined) {
				return 1.0;
			}
			if (tool.job == job) {
				return tool.bonus;
			} else {
				return 1.0;
			}
		},
		
		//Whether a tool helps with a job. Diggers use mining tools as well as digging ones
		suitsJob: function(key, job) {
			if (key == null || job == null) {
				return false;
			}
			var toolJob = manufacturing.recipes[key].job;
			return toolJob == job || (job == "digging" && toolJob == "mining");
		},

		renderPanel: function() {
			var inuseDiv = $("div#tools-inuse");
			inuseDiv.empty();
			var wrongTools = 0;
			for (var i=0; i<dwarfs.residents.length; i++) {
				var d = dwarfs.residents[i];
				//Idle dwarfs aren't using their tool, so it can't be the wrong one
				if (d.tool != null && d.job != null && !tools.suitsJob(d.tool, d.job)) {
					wrongTools++;
				}
				var job = "";
				if (d.job != null) {
					job = d.job;
				}
				var tool = "";
				if (d.tool != null) {
					tool = manufacturing.recipes[d.tool].name;
				}
				inuseDiv.append("<div class='list-select' data-key='" + i + "'><span class='left'>" + d.name + "<br/><span class='dark-grey smaller pad-sides'>" + job + "</span></span><span class='right dark-green'>" + tool + "</span><div class='clear'/><hr/></div>");
			}

			//With Job Sheets, warn about dwarfs whose tool doesn't help with their job
			var showWarning = research.ideas.jobsheets.researched && wrongTools > 0;
			$("div#wrong-tools")
				.text(wrongTools + (wrongTools == 1 ? " dwarf has" : " dwarfs have") + " the wrong tool")
				.toggleClass("hidden", !showWarning);
			
			//Spare tools, as cards like the plans on the smithing panel
			var spareDiv = $("div#tools-spare");
			spareDiv.empty();

			for (var prop in manufacturing.stock) {
				var inUse = tools.assigned[prop];
				if (inUse === undefined) {
					inUse = 0;
				}
				var stock = manufacturing.stock[prop];
				var spare = stock - inUse;
				if (spare > 0) {
					var item = manufacturing.recipes[prop];
					spareDiv.append(
						"<div class='list-select card' data-key='" + item.key + "'>" +
							"<div class='card-top'>" +
								"<span class='card-name'>" + item.name + "</span>" +
								"<span class='card-count' title='How many are spare'>\u00d7" + spare + "</span>" +
							"</div>" +
							"<div class='card-details'>" + item.tooltip + "</div>" +
						"</div>");
				}
			}
			if (spareDiv.children().length == 0) {
				spareDiv.append("<div class='list-empty'>No spare tools. Smiths make them on the Smithing panel.</div>");
			}

			//Rebuilding the lists loses the highlight, so put it back on whatever was selected
			tools.reselect(inuseDiv);
			tools.reselect(spareDiv);
		},

		//Highlights the item in a list whose key was selected, if it's still there
		reselect: function(listDiv) {
			var key = listDiv.data("key");
			if (key === undefined) {
				return;
			}
			listDiv.children("div.list-select").filter(function() {
				return $(this).data("key") == key;
			}).addClass("list-selected");
		}
};

$(document).ready(function() {
	
	$("button#tool-assign").click(function() {
		var resident = $("div#tools-inuse").data("key");
		var tool = $("div#tools-spare").data("key");
		
		if (resident == undefined || tool == undefined) {
			return;
		}
		
		var inUse = tools.assigned[tool];
		if (inUse === undefined) {
			tools.assigned[tool] = 1;
		} else {
			tools.assigned[tool]++;
		}
		
		var d = dwarfs.residents[resident];
		
		//Unassign current tool if the dwarf has one
		if (d.tool != null) {
			tools.assigned[d.tool]--;
		}
		
		//Assign tool
		d.tool = tool;
		
		$("div#tools-inuse").removeData("key");
		$("div#tools-spare").removeData("key");
		
		tools.renderPanel();
	});
	
	
	$("button#tool-unassign").click(function() {
		var resident = $("div#tools-inuse").data("key");
		
		if (resident == undefined) {
			return;
		}
		
		var d = dwarfs.residents[resident];
		if (d.tool != null) {
			tools.assigned[d.tool]--;
			d.tool = null;
			$("div#tools-inuse").removeData("key");
			$("div#tools-spare").removeData("key");
			tools.renderPanel();
		}
		
	});
	
});