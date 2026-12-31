import type { PluginApi } from './host';
import { mountProviders } from './pv';
import { PV_STRINGS } from './pv-strings';
import { PV_CSS } from './pv-style';

/** MiniTerm plugin: API keys and settings of LLM providers (check the key, list the models of the plan, mask the key). */
export default {
  id: 'providers',
  title: 'Провайдеры',
  icon: 'key-round',
  strings: PV_STRINGS,
  css: PV_CSS,
  mount(root: HTMLElement, api: PluginApi) {
    mountProviders(root, api);
  },
};
