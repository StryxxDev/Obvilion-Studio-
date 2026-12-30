'use strict';

// Editor de perfil (foto e nome de usuário). Carregado sob demanda pelo menu dos três tracinhos.
(function () {
  const V = 260; // lado da área de recorte na tela
  const OUT = 384; // lado da foto enviada (px)
  const USERNAME = /^[a-zA-Z0-9_]{3,24}$/;

  window.showProfileEditor = function showProfileEditor(user) {
    const dlg = el('dialog', 'dialog pf-dialog');
    dlg.addEventListener('close', () => { if (state.url) URL.revokeObjectURL(state.url); dlg.remove(); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

    const state = { img: null, url: '', scale: 1, min: 1, x: 0, y: 0, zoom: 1, removed: false, busy: false };

    // ----- cabeçalho
    const head = el('div', 'pf-head');
    const close = el('button', 'pf-x');
    close.type = 'button';
    close.setAttribute('aria-label', 'Fechar');
    close.append(icon('x', 18));
    close.addEventListener('click', () => dlg.close());
    head.append(el('h2', '', 'Editar perfil'), close);

    // ----- foto
    const stage = el('div', 'pf-stage');
    const file = el('input');
    file.type = 'file';
    file.accept = 'image/png,image/jpeg,image/webp,image/gif';
    file.hidden = true;
    const pick = el('button', 'btn small', user.avatar_url ? 'Trocar foto' : 'Escolher foto');
    pick.type = 'button';
    const remove = el('button', 'bsec small pf-remove', 'Remover foto');
    remove.type = 'button';
    const photoBtns = el('div', 'pf-btns');
    photoBtns.append(pick, remove);

    const zoomWrap = el('label', 'pf-zoom');
    zoomWrap.hidden = true;
    const zoom = el('input');
    zoom.type = 'range';
    zoom.min = '1';
    zoom.max = '3';
    zoom.step = '0.01';
    zoom.value = '1';
    zoom.setAttribute('aria-label', 'Zoom da foto');
    zoomWrap.append(el('span', '', 'Zoom'), zoom);
    const hint = el('p', 'pf-hint', 'PNG, JPG ou WEBP. Arraste a foto para ajustar o enquadramento.');
    hint.hidden = true;

    const canvas = el('canvas', 'pf-canvas');
    canvas.width = V;
    canvas.height = V;
    canvas.hidden = true;
    const current = avatarEl(user, 120);
    current.classList.add('pf-current');
    stage.append(current, canvas);

    let currentNode = current;
    const swapCurrent = () => {
      const n = avatarEl(state.removed ? { username: user.username } : user, 120);
      n.classList.add('pf-current');
      currentNode.replaceWith(n);
      currentNode = n;
    };

    // ----- recorte
    const ctx = canvas.getContext('2d');
    function clampPos() {
      const w = state.img.width * state.scale;
      const h = state.img.height * state.scale;
      state.x = Math.min(0, Math.max(V - w, state.x));
      state.y = Math.min(0, Math.max(V - h, state.y));
    }
    function draw() {
      if (!state.img) return;
      clampPos();
      ctx.clearRect(0, 0, V, V);
      ctx.drawImage(state.img, state.x, state.y, state.img.width * state.scale, state.img.height * state.scale);
      // escurece fora do círculo para mostrar o que vai aparecer
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.beginPath();
      ctx.rect(0, 0, V, V);
      ctx.arc(V / 2, V / 2, V / 2 - 2, 0, Math.PI * 2, true);
      ctx.fill('evenodd');
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(V / 2, V / 2, V / 2 - 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    function setZoom(z) {
      // mantém o centro da área de recorte no mesmo ponto da foto
      const cx = (V / 2 - state.x) / state.scale;
      const cy = (V / 2 - state.y) / state.scale;
      state.zoom = z;
      state.scale = state.min * z;
      state.x = V / 2 - cx * state.scale;
      state.y = V / 2 - cy * state.scale;
      draw();
    }
    zoom.addEventListener('input', () => setZoom(Number(zoom.value)));

    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: state.x, oy: state.y };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const k = V / canvas.getBoundingClientRect().width;
      state.x = drag.ox + (e.clientX - drag.x) * k;
      state.y = drag.oy + (e.clientY - drag.y) * k;
      draw();
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      if (!f.type.startsWith('image/')) return setErr('Escolha um arquivo de imagem.');
      if (f.size > 20 * 1024 * 1024) return setErr('Essa imagem é muito grande (máximo 20 MB).');
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        if (state.url) URL.revokeObjectURL(state.url);
        state.url = url;
        state.img = img;
        state.removed = false;
        state.min = Math.max(V / img.width, V / img.height);
        state.scale = state.min;
        state.zoom = 1;
        zoom.value = '1';
        state.x = (V - img.width * state.scale) / 2;
        state.y = (V - img.height * state.scale) / 2;
        currentNode.hidden = true;
        canvas.hidden = false;
        zoomWrap.hidden = false;
        hint.hidden = false;
        setErr('');
        draw();
        sync();
      };
      img.onerror = () => { URL.revokeObjectURL(url); setErr('Não consegui abrir essa imagem. Tente PNG, JPG ou WEBP.'); };
      img.src = url;
    });

    remove.addEventListener('click', () => {
      state.img = null;
      state.removed = true;
      canvas.hidden = true;
      zoomWrap.hidden = true;
      hint.hidden = true;
      currentNode.hidden = false;
      swapCurrent();
      setErr('');
      sync();
    });

    // ----- nome
    const nameLabel = el('label', 'pf-field');
    nameLabel.append(el('span', '', 'Nome de usuário'));
    const name = el('input');
    name.type = 'text';
    name.value = user.username;
    name.maxLength = 24;
    name.autocomplete = 'off';
    name.spellcheck = false;
    nameLabel.append(name, el('small', '', '3 a 24 caracteres: letras, números e _.'));

    const err = el('p', 'pf-err');
    err.setAttribute('role', 'alert');
    err.hidden = true;
    function setErr(msg) { err.textContent = msg; err.hidden = !msg; }

    // ----- ações
    const save = el('button', 'btn', 'Salvar');
    save.type = 'button';
    const cancel = el('button', 'bsec', 'Cancelar');
    cancel.type = 'button';
    cancel.addEventListener('click', () => dlg.close());
    const actions = el('div', 'pf-actions');
    actions.append(cancel, save);

    const hadPhoto = Boolean(user.avatar_url);
    function dirty() {
      const nameChanged = name.value.trim() !== user.username;
      return Boolean(state.img) || (state.removed && hadPhoto) || nameChanged;
    }
    function sync() {
      remove.hidden = !(state.img || (hadPhoto && !state.removed));
      save.disabled = state.busy || !dirty();
    }
    name.addEventListener('input', () => { setErr(''); sync(); });

    function cropBlob() {
      const out = document.createElement('canvas');
      out.width = OUT;
      out.height = OUT;
      const o = out.getContext('2d');
      const k = OUT / V;
      o.imageSmoothingQuality = 'high';
      o.drawImage(state.img, state.x * k, state.y * k, state.img.width * state.scale * k, state.img.height * state.scale * k);
      return new Promise((resolve, reject) => {
        out.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível preparar a foto.'))), 'image/webp', 0.9);
      }).then((b) => (b.type === 'image/webp' ? b : new Promise((resolve, reject) => out.toBlob((j) => (j ? resolve(j) : reject(new Error('Não foi possível preparar a foto.'))), 'image/jpeg', 0.9))));
    }

    save.addEventListener('click', async () => {
      const username = name.value.trim();
      if (!USERNAME.test(username)) return setErr('Nome de usuário: 3 a 24 caracteres, só letras, números e _.');
      state.busy = true;
      save.disabled = true;
      save.textContent = 'Salvando…';
      setErr('');
      const fresh = { ...user };
      try {
        if (state.img) {
          const blob = await cropBlob();
          const form = new FormData();
          form.append('image', blob, 'avatar.' + (blob.type === 'image/webp' ? 'webp' : 'jpg'));
          fresh.avatar_url = (await api('/me/avatar', { method: 'POST', form })).avatar_url;
        } else if (state.removed && hadPhoto) {
          await api('/me/avatar', { method: 'DELETE' });
          fresh.avatar_url = null;
        }
        if (username !== user.username) {
          fresh.username = (await api('/me/profile', { method: 'PATCH', json: { username } })).username;
        }
        // atualiza o menu da página sem recarregar
        const wrap = document.querySelector('.menu-wrap');
        if (wrap && wrap.parentElement) wrap.parentElement.replaceChildren(buildUserMenu(fresh));
        window.dispatchEvent(new CustomEvent('profile:updated', { detail: fresh }));
        toast('Perfil atualizado');
        dlg.close();
      } catch (e) {
        // se a foto já foi salva mas o nome falhou, o menu ainda reflete a foto nova
        if (fresh.avatar_url !== user.avatar_url) {
          user.avatar_url = fresh.avatar_url;
          const wrap = document.querySelector('.menu-wrap');
          if (wrap && wrap.parentElement) wrap.parentElement.replaceChildren(buildUserMenu(user));
          state.img = null;
          state.removed = false;
          canvas.hidden = true;
          zoomWrap.hidden = true;
          hint.hidden = true;
          currentNode.hidden = false;
          swapCurrent();
        }
        setErr(e.message);
        state.busy = false;
        save.textContent = 'Salvar';
        sync();
      }
    });

    const form = el('div', 'pf-body');
    form.append(stage, photoBtns, zoomWrap, hint, file, nameLabel, err);
    dlg.append(head, form, actions);
    document.body.append(dlg);
    sync();
    dlg.showModal();
  };
})();
