// /js/pages/model.mjs — Model and Data Resources: sources, forecasting model, calculations, data quality, limitations.
import {request} from '../core/api.mjs';
import {initShell} from '../components/shell.mjs';
import {initTabs} from '../components/tabs.mjs';
import {sourcesTable, modelSummary} from '../components/overview.mjs';

export async function initializeModel(env, api = request) {
  const {document: doc} = env;
  const select = initTabs(doc, doc.getElementById('modelTabs'), {hash: env.location?.hash});
  env.window?.addEventListener('hashchange', () => select(env.location.hash.slice(1)));
  try {
    const data = await api('/api/public/overview');
    doc.getElementById('sourceTable').innerHTML = sourcesTable(data.sources);
    doc.getElementById('modelInfo').innerHTML = modelSummary(data.model);
  } catch (err) {
    for (const id of ['sourceTable', 'modelInfo']) doc.getElementById(id).innerHTML = `<p class="message error">${err.message.replace(/[<>&]/g, '')} The descriptions on this page are still current.</p>`;
  }
}

if (typeof document !== 'undefined') { initShell(globalThis); initializeModel(globalThis); }
