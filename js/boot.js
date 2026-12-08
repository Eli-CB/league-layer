// League Layer: the last module in index.html — nothing imports it, so it runs after the whole
// module graph is in, and start-up can touch every file's bindings. (In the import cycles between
// the other files, a module's body can run before files that come after it in the tag order; only
// an entry nothing imports is guaranteed to run last.)
import { onBoot } from './core.js?v=__BUILD__';
import { init } from './actions.js?v=__BUILD__';

for (const fn of onBoot.list || []) fn(); // files' ui/store defaults, which can't run top-level in a cycle
init();
