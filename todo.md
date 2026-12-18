# To do

## Big

Game mechanics, progression curves and the like.

- [ ] Prestige: a way to reset the colony in exchange for a lasting bonus that carries over to the next run

## Small

Finishing individual pieces: how a building works, what a research item unlocks, and so on.

- [ ] Work out storage limits from the buildings owned (like dwarf capacity), instead of adding to them on purchase and saving them, so furnishings can improve storage buildings
- [ ] Catch-up ticks: run missed ticks from the clock (capped) when the tab has been frozen or throttled, as a safety net behind the Web Worker
- [ ] Starvation: decide what happens when there's no food (currently food just sits at 0)
- [ ] Deep Mines: decide what it does (its research action is a TODO)
- [ ] Faith: decide what it's used for
- [ ] Save the influx cheat's extra capacity, or not (currently lost on reload)
- [ ] Performance: rebuild the population bar only when it changes, and cache jQuery selectors used every tick
