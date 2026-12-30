function source(platformOrigin) {
  return `(function () {
  var P = ${JSON.stringify(platformOrigin)};
  var pending = {};
  var next = 1;
  function call(type, payload) {
    return new Promise(function (resolve, reject) {
      if (window.parent === window) {
        reject(new Error('O Obvilion só funciona dentro do player da plataforma.'));
        return;
      }
      var id = next++;
      var timer = setTimeout(function () {
        delete pending[id];
        reject(new Error('Tempo esgotado.'));
      }, 15000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      window.parent.postMessage({ obv: 1, id: id, type: type, payload: payload || {} }, P);
    });
  }
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || e.origin !== P) return;
    var d = e.data;
    if (!d || d.obv !== 1 || !pending[d.id]) return;
    var p = pending[d.id];
    clearTimeout(p.timer);
    delete pending[d.id];
    if (d.ok) p.resolve(d.data);
    else p.reject(new Error(d.error || 'Erro'));
  });
  window.Obvilion = {
    init: function () { return call('init'); },
    submitScore: function (score, meta) { return call('submitScore', { score: score, meta: meta }); },
    getLeaderboard: function (limit) { return call('getLeaderboard', { limit: limit }); },
    save: function (key, value) { return call('saveSet', { key: key, value: value }); },
    load: function (key) { return call('saveGet', { key: key }); }
  };
})();
`;
}

module.exports = { source };
