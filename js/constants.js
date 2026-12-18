constants = {

		//Real time between game ticks, in milliseconds. Timed things (eg smithing) count in milliseconds of game time
		tickLength: 1000,

		//Base values for food
		baseForage: 1.5,	//forages gather this much per tick
		baseFarming: 2.0,	//farmers produce this much per tick
		baseFoodEat: 1.0,	//each dwarf eats this per tick
		
		//Base value for digging is 0.2 per tick per dwarf
		baseDig: 0.2,
		
		//Base value for ore is 0.1 per tick per dwarf
		baseOre: 0.1,
		
		//Base value for smelting is 0.05 per tick per dwarf
		baseSmelt: 0.05,
		
		//base value for research (tinkering) is 1 per tick per dwarf
		baseResearch: 1,
		//base value for faith (preaching) is 2 per tick per dwarf
		baseFaith: 2,
		
		//Price escalation
		pricesEscalate: 1.4,
		
		//Appearance requirements, ie how much of the resources you need before it appears
		appearanceRequirements: 0.5,

		//Order: how organised the colony is. It's unlocked when the population reaches this many dwarfs...
		orderUnlockPopulation: 15,
		//...and starts at this value
		orderStart: 100,
		//Order lost for every dwarf over this population
		orderCrowdingThreshold: 15,
		orderPerExtraDwarf: 1,
		//Order lost for every full group of this many dwarfs in the same job
		orderJobGroupSize: 5,
		orderPerJobGroup: 1,
		//How much each foreman (supervising dwarf) removes from every job's penalty
		orderPerSupervisor: 1,
		//The Religion and Deep Mines research ideas appear once the population reaches this
		townPopulation: 30,

		//Room for this many dwarfs before any buildings
		baseCapacity: 1,

		//How many store rooms must be built before cellars are unlocked
		cellarUnlockStorerooms: 9,

		//Order scales resource production as a percentage (100 = normal), up to this cap
		orderProductionCap: 200
};