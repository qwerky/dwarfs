dwarfs = {
		citizens: 0,	// how many dwarfs you have
		capacity: constants.baseCapacity,	// max dwarfs in kingdom. Worked out by calculateCapacity(), not saved
		cheatCapacity: 0,	// extra room added by the influx cheat
		
		//Array of all the dwarfs in the kingdom
		residents: [
		],
		
		addCitizen: function() {
			dwarfs.citizens++;
			var d = new Dwarf();
			dwarfs.residents.push(d);
			kingdom.calculateOrder();
			dwarfs.checkPopulationUnlocks();
			tools.renderPanel();
			return d;
		},
		
		//How many dwarfs are doing the job
		jobs: {
			foraging: 1,
			digging: 0,
			tinkering: 0,
			smelting: 0,
			smithing: 0,
			farming: 0,
			supervising: 0,
			preaching: 0,
		},

		//How many dwarfs can do the job, -1 means no limit
		workspace: {
			foraging: -1,
			digging: -1,
			tinkering: 0,
			smelting: 0,
			smithing: 0,
			farming: 0,
			supervising: 0,
			preaching: 0,
		},
		
		//Recounts how many dwarfs are in each job from the residents
		recountJobs: function() {
			for (var job in dwarfs.jobs) {
				dwarfs.jobs[job] = 0;
			}
			for (var i=0; i<dwarfs.residents.length; i++) {
				var job = dwarfs.residents[i].job;
				if (job != null) {
					dwarfs.jobs[job]++;
				}
			}
		},

		//Everything that unlocks when the population reaches a milestone, all in one place. Population only changes
		//when a dwarf arrives, so it's called then (and when a save is loaded, which also catches up saves made before
		//a milestone existed), never per tick. Each step must be safe to repeat: research.unlock() does nothing for
		//ideas already listed or researched
		checkPopulationUnlocks: function() {
			if (dwarfs.citizens >= constants.orderUnlockPopulation) {
				if (!kingdom.orderUnlocked) {
					kingdom.unlockOrder();
				}
				research.unlock(research.ideas.organisation);
			}
			if (dwarfs.citizens >= constants.townPopulation) {
				research.unlock(research.ideas.religion);
				research.unlock(research.ideas.deepmines);
			}
		},

		//Works out how many dwarfs the kingdom has room for from the buildings owned. Call it whenever
		//buildings are bought, or something (eg a furnishing) changes how many dwarfs a building houses
		calculateCapacity: function() {
			var capacity = constants.baseCapacity + dwarfs.cheatCapacity;
			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				if (b.populationCapacity) {
					capacity += b.owned * b.populationCapacity;
				}
			}
			dwarfs.capacity = capacity;
		},

		//Works out how many dwarfs each job has room for from the buildings owned.
		//Jobs with no limit (-1) are left alone.
		calculateWorkspace: function() {
			for (var job in dwarfs.workspace) {
				if (dwarfs.workspace[job] != -1) {
					dwarfs.workspace[job] = 0;
				}
			}
			for (var i=0; i<kingdom.buildings.length; i++) {
				var b = kingdom.buildings[i];
				if (b.jobSpace) {
					dwarfs.workspace[b.jobSpace] += b.owned;
				}
			}
		},

		getIdle: function() {
			var idle = dwarfs.citizens;
			for (var prop in dwarfs.jobs) {
				idle -= dwarfs.jobs[prop];
			}
			return idle;
		},
		
		goForaging: function() {
			//Try and find an idle dwarf to go foraging
			for (var i=0; i<dwarfs.residents.length; i++) {
				var d = dwarfs.residents[i];
				if (d.job == null) {
					d.job = "foraging";
					dwarfs.jobs.foraging++;
					kingdom.calculateOrder();
					return d;
				}
			}

			//No idle dwarfs found
			for (var i=0; i<dwarfs.residents.length; i++) {
				var d = dwarfs.residents[i];
				if (d.job != "foraging" && d.job != "farming") {
					var oldJob = d.job;
					dwarfs.jobs[oldJob]--;
					d.job = "foraging";
					dwarfs.jobs.foraging++;
					kingdom.calculateOrder();
					tools.renderPanel();	//they're still holding their old tool
					logEvent(d.name + " is too hungry to continue " + oldJob);
					return d;
				}
			}
		},
		
		//Puts an idle dwarf in the job. With Job Sheets, idle dwarfs carrying a tool for the job go first
		assignJob: function(job) {
			var d = null;
			if (research.ideas.jobsheets.researched) {
				d = dwarfs.findResident(function(r) {
					return r.job == null && tools.suitsJob(r.tool, job);
				});
			}
			if (d == null) {
				d = dwarfs.findResident(function(r) {
					return r.job == null;
				});
			}
			if (d == null) {
				return;
			}
			d.job = job;
			dwarfs.jobs[job]++;
			kingdom.calculateOrder();
			tools.renderPanel();
			return d;
		},

		//Takes a dwarf out of the job. With Job Sheets, dwarfs carrying a tool for some other job go first
		//(they may have something better to do), then dwarfs with no tool, and those with the right tool last
		unassignJob: function(job) {
			var d = null;
			if (research.ideas.jobsheets.researched) {
				d = dwarfs.findResident(function(r) {
					return r.job == job && r.tool != null && !tools.suitsJob(r.tool, job);
				});
				if (d == null) {
					d = dwarfs.findResident(function(r) {
						return r.job == job && r.tool == null;
					});
				}
			}
			if (d == null) {
				d = dwarfs.findResident(function(r) {
					return r.job == job;
				});
			}
			if (d == null) {
				return;
			}
			d.job = null;
			dwarfs.jobs[job]--;
			kingdom.calculateOrder();
			tools.renderPanel();
			return d;
		},

		//The first resident that matches, or null
		findResident: function(matches) {
			for (var i=0; i<dwarfs.residents.length; i++) {
				if (matches(dwarfs.residents[i])) {
					return dwarfs.residents[i];
				}
			}
			return null;
		},
		
		//Why another dwarf can't be put in this job right now, or null if one can
		whyCantAssign: function(job) {
			var max = dwarfs.workspace[job];
			if (max != -1 && dwarfs.jobs[job] >= max) {
				var building = dwarfs.buildingFor(job);
				var name = building ? building.name : "building";
				return max == 0 ? "No room: build a " + name : "No room: build another " + name;
			}
			if (dwarfs.getIdle() == 0) {
				return "No idle dwarfs";
			}
			return null;
		},

		//The building that makes room for a job, if there is one
		buildingFor: function(job) {
			for (var i=0; i<kingdom.buildings.length; i++) {
				if (kingdom.buildings[i].jobSpace == job) {
					return kingdom.buildings[i];
				}
			}
			return null;
		},

		renderPanel: function() {
			var idle = dwarfs.getIdle();

			//Header
			$("span#citizens").text(dwarfs.citizens);
			$("span#capacity").text(dwarfs.capacity);
			$("span#free-dwarfs").text(idle);
			$("span#idle-note").toggleClass("has-idle", idle > 0);

			dwarfs.renderPopulationBar(idle);

			//Job rows: count (out of the limit, for jobs that have one) and which buttons work
			$("div#job-list div.job").each(function() {
				var job = $(this).data("job");
				var count = dwarfs.jobs[job];
				var max = dwarfs.workspace[job];
				$(this).find("span.count").text(max == -1 ? count : count + "/" + max);
				$(this).find("button.plus").prop("disabled", dwarfs.whyCantAssign(job) !== null);
				$(this).find("button.minus").prop("disabled", count == 0);
			});
		},

		//The bar under the header: a block per job sized by how many dwarfs do it, then idle dwarfs, then room for more.
		//Blocks are divided into one segment per dwarf while the kingdom is small enough for that to be readable
		renderPopulationBar: function(idle) {
			var bar = $("div#population-bar");
			bar.empty();
			var perDwarf = dwarfs.capacity <= 40;

			var addBlock = function(cls, n) {
				if (n <= 0) {
					return;
				}
				var block = $("<span class='pop-block " + cls + "'></span>");
				block.css("flex-grow", n);
				if (perDwarf) {
					block[0].style.setProperty("--segments", n);	//jQuery 2's css() can't set custom properties
				}
				bar.append(block);
			};

			for (var job in dwarfs.jobs) {
				addBlock("job-" + job, dwarfs.jobs[job]);
			}
			addBlock("idle", idle);
			addBlock("room", dwarfs.capacity - dwarfs.citizens);
		},

		//Shows the tooltip for a job row: what the job does, and why no more dwarfs can be added if that's the case
		showJobTooltip: function(row) {
			var job = row.data("job");
			var html = "<span>" + row.data("description") + "</span>";
			var reason = dwarfs.whyCantAssign(job);
			if (reason !== null) {
				html += "<br/><span class='tooltip-warning smaller'>" + reason + "</span>";
			}
			if (kingdom.orderUnlocked) {
				var penalty = kingdom.jobOrderPenalty(job);
				if (penalty > 0) {
					html += "<br/><span class='tooltip-bad smaller'>&minus;" + penalty + " order</span>";
				}
			}
			html += "<hr/><span class='dark-grey smaller'>Shift-click + or &minus; to move as many as you can</span>";
			dwarfs.showTooltipBelow(row, html);
		},

		showTooltipBelow: function(element, html) {
			var tooltip = $("div#job-tooltip");
			tooltip.html(html);
			tooltip.removeClass("hidden");
			var offset = element.offset();
			tooltip.offset({top: offset.top + element.outerHeight() + 4, left: offset.left});
		},

		//Tooltip text for the population bar: how many dwarfs do what
		populationSummary: function() {
			var lines = [];
			$("div#job-list div.job").not(".hidden").each(function() {
				var job = $(this).data("job");
				if (dwarfs.jobs[job] > 0) {
					lines.push($(this).find("span.card-name").text() + ": " + dwarfs.jobs[job]);
				}
			});
			var idle = dwarfs.getIdle();
			if (idle > 0) {
				lines.push("Idle: " + idle);
			}
			var room = dwarfs.capacity - dwarfs.citizens;
			if (room > 0) {
				lines.push("Room for " + room + " more");
			}
			return lines.join("<br/>");
		}
};


//Dwarf class
function Dwarf() {
	this.name = names.generate();
	this.job = null;
	this.tool = null;
}


names = {
	first: [
	        "Bulby",
	        "Donger",
	        "Grub",
	        "Bob",
	        "Runkle",
	        "Hefty",
	        "Thrum",
	        "Finkle",
	        "Boggy",
	        "Dingle",
	        "Biffa",
	        "Dirg",
	        "Frump",
	        "Grumbo",
	        "Tharg",
	        "Bodkin",
	        "Nubbin",
	        "Murk",
	        "Gristle",
	        "Wumble",
	        "Clod",
	        "Dunk",
	        "Pudge",
	        "Burl",
	        "Gubbins",
	        "Lumpy",
	        "Snagg",
	        "Thudd",
	        "Mungo",
	        "Krum",
	        "Grizzle",
	        "Bramm",
	        "Dobbin",
	        "Hork",
	        "Plunk",
	        "Rumbo",
	        "Stubb",
	        "Wodge",
	        "Nobble",
	        "Scrag",
	        "Brunt",
	        "Oggy",
	        "Chuff",
	        "Morg",
	        "Brisket",
	        "Gertie",
	        "Mabbs",
	        "Bertha",
	        "Hulda",
	        "Nell",
	        "Brenna",
	        "Dagny",
	        "Grimhilde",
	        "Helga",
	        "Hildy",
	        "Gudrun",
	        "Mildred",
	        "Ethelburga",
	        "Brunella",
	        "Gretta",
	        "Dorka",
	        "Ottilie",
	        "Wilhelmina",
	        "Rosabund",
	        "Gunnhild",
	        "Marjory",
	        "Tilda",
	        "Frideswide"
	],
	
	second: [
	         "Thickskull",
	         "Stronginthearm",
	         "Brodebung",
	         "Headcleaver",
	         "Muckshifter",
	         "The Squat",
	         "Thunderpants",
	         "Aleswigger",
	         "Tuffnutt",
	         "Hillman",
	         "Stonebelly",
	         "Rockgrubber",
	         "Picklebeard",
	         "Anvilhead",
	         "Mudfoot",
	         "Gravelguts",
	         "Beerbottom",
	         "Coalnose",
	         "Deepdelver",
	         "Boulderbum",
	         "Hammerhand",
	         "Grimcheeks",
	         "Copperkettle",
	         "Slagheap",
	         "Bellowsbreath",
	         "Oretooth",
	         "Fungusfoot",
	         "Grumblegut",
	         "Pebblepocket",
	         "Mossbeard",
	         "Flintknuckle",
	         "Cragjaw",
	         "Dustbeard",
	         "Knucklebones",
	         "Puddingfist",
	         "Lampwick",
	         "Gemhoarder",
	         "Tankardson",
	         "Barrelchest",
	         "Soupbeard",
	         "The Unwashed",
	         "The Loud",
	         "The Lesser",
	         "The Mostly Sober",
	         "Two-Ales",
	         "Half-Beard"
	],
	
	generate: function() {
		var f = Math.floor((Math.random() * names.first.length));
		var s = Math.floor((Math.random() * names.second.length));
		return names.first[f] + " " + names.second[s];
	}
};


$(document).ready(function() {
	
	//+ puts an idle dwarf in the job; shift-click puts in as many as can go
	$("div#job-list button.plus").click(function(e) {
		var job = $(this).closest("div.job").data("job");
		do {
			if (dwarfs.whyCantAssign(job) !== null) {
				break;
			}
			dwarfs.assignJob(job);
		} while (e.shiftKey);
		dwarfs.renderPanel();
		dwarfs.showJobTooltip($(this).closest("div.job"));
	});

	//- takes a dwarf out of the job; shift-click takes them all out
	$("div#job-list button.minus").click(function(e) {
		var job = $(this).closest("div.job").data("job");
		do {
			if (dwarfs.jobs[job] == 0) {
				break;
			}
			dwarfs.unassignJob(job);
		} while (e.shiftKey);
		dwarfs.renderPanel();
		dwarfs.showJobTooltip($(this).closest("div.job"));
	});

	//Tooltips: what a job does (and why + isn't working), and the population breakdown
	$("div#job-list div.job").on("mouseenter", function() {
		dwarfs.showJobTooltip($(this));
	}).on("mouseleave", function() {
		$("div#job-tooltip").addClass("hidden");
	});

	$("div#population-bar").on("mouseenter", function() {
		dwarfs.showTooltipBelow($(this), dwarfs.populationSummary());
	}).on("mouseleave", function() {
		$("div#job-tooltip").addClass("hidden");
	});
	
	if (cheatmode) {
		$("button#influx").removeClass("hidden");
	}
	
	$("button#influx").click(function() {
		dwarfs.cheatCapacity += 10;
		dwarfs.calculateCapacity();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.addCitizen();
		dwarfs.renderPanel();
	});
	
});