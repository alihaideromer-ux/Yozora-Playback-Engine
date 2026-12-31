(function (global) {
  'use strict';

  function createReceiver(options) {
    options = options || {};
    var engineApi = global.STXConnectivity;
    if (!engineApi || typeof engineApi.ConnectivityEngine !== 'function') {
      throw new Error('STX connectivity engine is not loaded. Refresh STX Lab and retry.');
    }
    var transport = options.transport || {
      request: async function (request) {
        var headers = Object.assign({ Accept: 'application/json' }, request.headers || {});
        if (request.body != null) headers['Content-Type'] = 'application/json';
        var response;
        try {
          response = await global.fetch(request.path, {
            method: request.method,
            headers: headers,
            body: request.body == null ? undefined : JSON.stringify(request.body),
            cache: 'no-store'
          });
        } catch (error) {
          error.code = error && error.code || 'network_offline';
          throw error;
        }
        var raw = await response.text();
        var data;
        try {
          data = raw ? JSON.parse(raw) : {};
        } catch (error) {
          var invalid = new Error('STX Probe API returned a non-JSON response (HTTP ' + response.status + ').');
          invalid.code = 'invalid_response';
          invalid.status = response.status;
          throw invalid;
        }
        if (!response.ok) {
          var failure = new Error(data && data.error ? data.error : 'STX Probe API request failed (HTTP ' + response.status + ').');
          failure.code = data && data.code ? data.code : 'http_error';
          failure.status = response.status;
          throw failure;
        }
        return data;
      }
    };

    var engine = new engineApi.ConnectivityEngine({
      transport: transport,
      key: options.key,
      expectedWorkspaceId: options.workspaceId,
      clientId: options.clientId || 'stx-lab-browser',
      environment: options.environment || (global.location && global.location.origin) || 'browser',
      apiRoot: options.apiRoot || engineApi.API_ROOT,
      onDiagnostic: options.onDiagnostic || function (entry) {
        if (global.console && typeof global.console.debug === 'function') global.console.debug('[STX connectivity]', entry);
      }
    });

    return {
      connect: function () { return engine.connect('receiver-status'); },
      receive: function (durableImporter) { return engine.receive(durableImporter); },
      engine: engine
    };
  }

  global.STXProbeConnectivityAdapter = { createReceiver: createReceiver };
})(window);
