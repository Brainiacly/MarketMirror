// /js/pages/status.mjs — Public System Status (FR-RES-08): availability, maintenance, data dates and the model.
import {request} from '../core/api.mjs';
import {displayDates} from '../core/format.mjs';
import {initShell} from '../components/shell.mjs';
import {sourcesTable, modelSummary, maintenanceList} from '../components/overview.mjs';

export async function renderStatus(doc, api = request) {
  const $ = id => doc.getElementById(id);
  try {
    await api('/api/health');
    const data = await api('/api/public/overview');
    $('pageStatus').textContent = 'Market Mirror is running.';
    $('pageStatus').className = 'message success';
    $('maintenance').innerHTML = maintenanceList(data.maintenance);
    $('updated').textContent = data.updated ? `Data last published ${displayDates(data.updated.slice(0, 10))}.` : 'Data has not been published yet.';
    $('sources').innerHTML = sourcesTable(data.sources);
    $('model').innerHTML = modelSummary(data.model);
  } catch (err) {
    $('pageStatus').textContent = `Market Mirror could not be reached. ${err.message}`;
    $('pageStatus').className = 'message error';
  }
}

if (typeof document !== 'undefined') { initShell(globalThis); renderStatus(document); }
