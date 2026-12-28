// UI events live outside the encoder and camera loops. All displays use textContent for user data.
function createWorkspace(store, actions) {
  'use strict';
  const $ = id => document.getElementById(id);
  const {state} = store;
  const {options} = state;
  const visible = (id, yes) => { $(id).hidden = !yes; };
  const pressed = (id, yes) => $(id).setAttribute('aria-pressed', String(yes));
  const text = (id, value) => { $(id).textContent = value; };
  const close = id => $(id).close();
  const open = id => $(id).showModal();
  const classes = document.body.classList;
  const supportedWake = !!navigator.wakeLock?.request;
  const supportedVibration = typeof navigator.vibrate === 'function';
  let focusMode = false, nativePending = false, profileSide = 'send';
  let receiver = 'idle';
  const diagnostics = () => !!$('packetInfo').textContent || !$('signal').hidden || !$('benchmark').hidden || !$('summaryLine').hidden;

  function reportStorage() {
    text('storageWarning', store.status);
    visible('storageWarning', !!store.status);
  }
  function save() { store.save(); reportStorage(); }
  function intro() {
    const descriptions = {
      locked:'文件已收齐，输入密码后即可还原。',
      check:'正在本机检查文件完整性。',
      ok:'请确认文件来源，保存后再关闭页面。',
      failed:'文件未能还原，请查看下方提示。',
      paused:'继续扫描原任务，已收分片会保留。'
    };
    document.querySelector('.top p').textContent = actions.info().reading ?
      descriptions[receiver] || '将摄像头对准发送端的二维码。' : '用另一台设备打开纸桥，选择「接收文件」扫码。';
  }
  function renderMode() {
    const {reading, hasTask} = actions.info();
    classes.toggle('playing-file', hasTask && !reading);
    classes.toggle('receiving', reading);
    classes.toggle('professional', options.pro);
    pressed('pro', options.pro);
    pressed('simple', !options.pro);
    visible('advanced', options.pro);
    text('title', reading ? '接收文件' : '发送文件');
    intro();
    if (reading) leaveFocus();
  }
  function expandPro() {
    for (const id of ['rxOptions', 'rxDiagnostic', 'playOptions', 'txDiagnostic']) $(id).open = options.pro;
  }
  function setMode(pro) {
    options.pro = pro;
    expandPro();
    renderMode();
    save();
    if (pro && !actions.info().reading) {
      $('advanced').scrollIntoView?.({block:'nearest'});
    }
  }
  $('simple').onclick = () => setMode(false);
  $('pro').onclick = () => setMode(true);

  const engines = {auto:'自动加速', fixed2:'固定 2 线程', fixed3:'固定 3 线程', classic:'兼容模式'};
  const paths = {auto:'自动取图', frame:'相机直读', gpu:'GPU 双通道', scaled:'Canvas 自适应', classic:'Canvas 原版'};
  const cadences = {auto:'自适应错峰', pair:'双格错峰', stagger:'逐格错峰', sync:'整屏同步'};
  function describe(side, v, long = true) {
    if (side === 'receive') {
      const [res, fps] = v.quality.split('-');
      return [(res === '2160' ? '4K 优先' : res+'p') + ' / ' + fps + ' 帧', engines[v.engine],
        long && paths[v.acquire]].filter(Boolean).join(' · ');
    }
    return [v.planes === 2 ? '四色' : '黑白', v.lanes === 4 ? '四码' : '单码', v.size+' B', v.speed+' 屏/秒',
      long && v.lanes === 4 && cadences[v.cadence], v.fountain ? '喷泉补码' : '分组纠错',
      long && (v.zip ? '自动压缩' : '不压缩'), long && (v.lock ? '加密' : '不加密'), long && v.autoFull && '自动全屏'
    ].filter(Boolean).join(' · ');
  }
  function renderSettings() {
    const v = state.send;
    const standard = v.lanes === 4 && v.speed === 10 && v.cadence === 'auto' && v.fountain;
    const mono = standard && v.size === 1600 && v.planes === 1;
    const dual = standard && v.size === 1400 && v.planes === 2;
    pressed('quick', mono);
    pressed('colorTrial', dual);
    visible('setupCadenceRow', v.lanes === 4);
    text('setup', mono ? '四码矩阵 · 自适应错峰 · 喷泉补码' : dual ?
      '四色双层为实验功能，建议接收端使用 4K 优先。' : describe('send', v, false));
    text('cameraSummary', describe('receive', state.receive, false));
  }
  function busy(active) {
    classes.toggle('busy', active);
    $('start').setAttribute('aria-busy', active);
    $('start').inert = active;
    for (const id of ['send','receive','tools','settings','help','simple','pro']) $(id).disabled = active;
    text('chooseText', active ? '正在处理…' : '选择文件');
  }
  function playing(running, paused = false) {
    $('play').classList.toggle('running', running);
    text('playState', running ? '正在播放' : paused ? '已暂停' : '准备播放');
  }
  function wake(status) {
    text('txWake', status);
    text('rxWake', status);
  }
  function receive(status) {
    receiver = status;
    intro();
    const live = status === 'live', ok = status === 'ok', failed = status === 'failed';
    const waiting = ['locked', 'check', 'failed'].includes(status);
    const done = waiting || ok;
    classes.toggle('scanning', live);
    $('read').classList.toggle('waiting', waiting);
    $('read').classList.toggle('finished', ok);
    $('read').classList.toggle('failed', failed);
    visible('captureActions', !done);
    visible('receiveInfo', !done);
    visible('rxOptions', !done);
    visible('completed', ok);
    visible('advice', live);
    visible('quickCheck', !live && !done && status!=='starting' && !$('probe').checked);
    visible('photos', !done && !$('probe').checked);
    visible('rxDiagnostic', diagnostics());
    visible('probeNotice', $('probe').checked && !done);
    const probing = $('probe').checked && live;
    visible('probeReading', probing);
    if (probing) text('probeReading','正在检测码位…');
    for (const id of ['stats','pct','progress','incoming','gaps']) visible(id, !probing);
    if (done && $('benchmark').hidden) visible('stats', false);
    const titles = {idle:'接收进度', starting:'正在启动相机', live:'接收进度', paused:'接收已暂停',
      check:'正在校验', locked:'等待解密', ok:'文件已还原', failed:'还原失败'};
    text('receiveState', live && $('probe').checked ? '识别测试' : titles[status]);
    text('speedLabel', done ? '平均速度' : '有效速度');
    if (status === 'locked') text('lensTitle','已收齐，等待解密');
    if (failed) {
      text('lensTitle','未能还原文件');
      text('lensHint','请查看下方提示');
    }
    if (status === 'starting') text('camera','正在启动…');
    if (done && actions.info().reading && status !== 'check') {
      $(ok ? 'save' : status === 'locked' ? 'secret' : 'gaps').scrollIntoView?.({block:'nearest'});
    }
  }
  function notify() {
    if (options.vibrate && supportedVibration && !document.hidden && actions.info().reading) {
      try { navigator.vibrate(100); } catch {}
    }
  }

  // Keep the same controls in browser fullscreen and in the page-only fallback.
  function setFocus(enabled) {
    focusMode = enabled;
    classes.toggle('focused', enabled);
    // Keep keyboard focus out of controls hidden behind the page-only overlay.
    document.querySelector('.mast').inert = enabled;
    if (enabled) $('toggle').focus({preventScroll:true});
    $('play').classList.toggle('focus', enabled);
    pressed('full', enabled);
    const label = enabled ? '退出全屏' : '切换全屏';
    $('full').setAttribute('aria-label', label);
    $('full').title = label + '（F）';
    visible('playNotice', false);
    actions.fit();
  }
  function leaveFocus() {
    if (!focusMode) return;
    setFocus(false);
    if (document.fullscreenElement === $('play')) document.exitFullscreen().catch(() => {});
  }
  async function enterFocus() {
    if (focusMode || nativePending || !actions.info().hasTask || actions.info().reading) return;
    setFocus(true);
    if (document.fullscreenEnabled && $('play').requestFullscreen) {
      nativePending = true;
      try {
        await $('play').requestFullscreen();
        if (!focusMode && document.fullscreenElement === $('play')) await document.exitFullscreen();
        return;
      } catch {} finally { nativePending = false; }
    }
    if (focusMode) {
      text('playNotice','页内放大 · 点全屏键退出');
      visible('playNotice', true);
    }
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && focusMode) setFocus(false);
    else actions.fit();
  });
  $('full').onclick = () => focusMode ? leaveFocus() : enterFocus();
  $('prev').onclick = () => actions.step(-1);
  $('next').onclick = () => actions.step(1);
  function toggle() {
    if (actions.info().running) actions.pause();
    else {
      if (state.send.autoFull && !focusMode) enterFocus();
      actions.run();
    }
  }
  $('toggle').onclick = toggle;
  document.addEventListener('keydown', event => {
    const {hasTask, reading} = actions.info();
    if (!hasTask || reading || event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey ||
        document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape' && focusMode) { leaveFocus(); return; }
    if (event.target.closest?.('input,select,textarea,[contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (key === ' ' && event.target.closest?.('button,a,summary') && event.target !== $('toggle')) return;
    if (![' ', 'f', 'arrowleft', 'arrowright'].includes(key)) return;
    event.preventDefault();
    if (event.repeat && (key === ' ' || key === 'f')) return;
    if (key === ' ') toggle();
    else if (key === 'f') $('full').click();
    else actions.step(key === 'arrowleft' ? -1 : 1);
  });

  // Catch drops on the document so a missed target never navigates away from an in-flight task.
  let dragDepth = 0;
  function resetDrag() { dragDepth = 0; classes.remove('dragging'); }
  const hasFiles = event => Array.from(event.dataTransfer?.types || []).includes('Files');
  function canDrop() {
    const {reading, hasTask, loading, draft} = actions.info();
    return !reading && !hasTask && !loading && !draft && !document.querySelector('dialog[open]');
  }
  document.addEventListener('dragenter', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (canDrop()) { dragDepth++; classes.add('dragging'); }
  });
  document.addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = canDrop() ? 'copy' : 'none';
  });
  document.addEventListener('dragleave', () => { if (--dragDepth <= 0) resetDrag(); });
  window.addEventListener('blur', resetDrag);
  document.addEventListener('drop', e => {
    resetDrag();
    if (!e.dataTransfer?.files?.length && !hasFiles(e)) return;
    e.preventDefault();
    if (!canDrop()) return;
    actions.chooseFiles(Array.from(e.dataTransfer.files));
  });
  $('drop').onclick = e => { if (!e.target.closest('button,input')) $('choose').click(); };

  // A profile only changes the selected side. Opening or importing a list never applies a preset.
  function profileMessage(message, error = false) {
    text('profileStatus', message);
    $('profileStatus').classList.toggle('error', error);
  }
  function blocked(side) {
    const {hasTask, live, loading} = actions.info();
    if (side === 'send' && (hasTask || loading)) return '请先在发送端选择「更换文件」，再调整发送配置。';
    if (side === 'receive' && (live || receiver === 'starting')) return '请暂停相机再切换接收配置。';
    return '';
  }
  function renderProfiles() {
    const side = profileSide;
    pressed('sendList', side === 'send');
    pressed('receiveList', side === 'receive');
    text('currentConfig', describe(side, state[side]));
    $('exportProfiles').disabled = !state.profiles.length;
    const list = $('profileList');
    list.replaceChildren();
    for (const item of state.profiles.filter(p => p.side === side)) {
      const row = document.createElement('div');
      const title = document.createElement('div');
      const caption = document.createElement('small');
      const apply = document.createElement('button');
      const remove = document.createElement('button');
      row.className = 'row';
      title.className = 'profile-title';
      title.textContent = item.name;
      caption.textContent = describe(side, item.values);
      title.append(caption);
      apply.className = 'link';
      apply.textContent = '应用';
      apply.onclick = () => {
        if (blocked(side)) return profileMessage(blocked(side), true);
        if (side === 'send' && state.send.lock && !item.values.lock &&
            !confirm('这个配置会关闭密码加密并清空已输入的密码。确定应用？')) return;
        state[side] = {...item.values};
        actions.apply(side);
        renderSettings();
        save();
        renderProfiles();
        profileMessage('已应用' + (side === 'send' ? '发送' : '接收') + '配置「' + item.name + '」。' + store.status);
      };
      remove.className = 'plain danger';
      remove.textContent = '移除';
      remove.onclick = () => {
        if (!confirm('移除常用配置「' + item.name + '」？当前参数不变。')) return;
        state.profiles = state.profiles.filter(p => p !== item);
        save();
        renderProfiles();
        profileMessage('已移除配置。' + store.status);
      };
      row.append(title, apply, remove);
      list.append(row);
    }
    if (!list.children.length) list.textContent = '还没有保存' + (side === 'send' ? '发送' : '接收') + '配置。';
  }
  function chooseList(side) {
    profileSide = side;
    $('profileName').value = '';
    renderProfiles();
    profileMessage(blocked(side) || store.status);
  }
  function manage(side) { chooseList(side); open('profiles'); }
  $('sendList').onclick = () => chooseList('send');
  $('receiveList').onclick = () => chooseList('receive');
  $('sendProfiles').onclick = $('saveTune').onclick = () => manage('send');
  $('receiveProfiles').onclick = () => manage('receive');
  $('manage').onclick = () => { close('prefs'); manage(actions.info().reading ? 'receive' : 'send'); };
  $('createProfile').onclick = () => {
    const item = {name: $('profileName').value.trim(), side:profileSide, values:state[profileSide]};
    try {
      if (!store.add(item)) {
        if (!confirm('已存在「' + item.name + '」，用当前参数覆盖？')) return;
        store.add(item, true);
      }
      $('profileName').value = '';
      reportStorage();
      renderProfiles();
      profileMessage('已保存「' + item.name + '」。' + store.status);
    } catch(e) { profileMessage(e.message, true); }
  };
  $('profileName').onkeydown = e => { if (!e.isComposing && e.key === 'Enter') $('createProfile').click(); };
  $('exportProfiles').onclick = () => {
    actions.saveObject(new Blob([store.exportText()], {type:'application/json'}), '纸桥常用配置.json');
  };
  $('importProfiles').onclick = () => $('configFile').click();
  $('configFile').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 65536) throw Error('配置文件超过 64 KB，请检查文件。');
      const {count, skipped} = store.importText(await file.text());
      reportStorage();
      renderProfiles();
      profileMessage('已导入 ' + count + ' 个，跳过 ' + skipped + ' 个同名配置。' + store.status);
    } catch(error) { profileMessage(error.message, true); }
  };

  for (const id of ['awake','vibrate','remember']) {
    $(id).checked = options[id];
    $(id).onchange = () => {
      options[id] = $(id).checked;
      if (id === 'awake') actions.updateWake();
      save();
      text('prefsState', store.status || (options.remember ? '设置已在本机保存。' : '下次打开将使用默认收发参数，常用配置不受影响。'));
    };
  }
  if (!supportedWake) { $('awake').checked = false; $('awake').disabled = true; text('awakeNote','此浏览器不支持保持亮屏，请留意系统锁屏时间。'); }
  if (!supportedVibration) { $('vibrate').checked = false; $('vibrate').disabled = true; text('vibrateNote','此浏览器不支持振动，完成后会显示校验结果。'); }
  $('reset').onclick = () => {
    const reason = blocked('send') || blocked('receive');
    if (reason) { text('prefsState', reason); return; }
    if (!confirm('恢复默认发送和接收参数？将关闭密码加密并清空已输入的发送密码。常用配置和接收进度不变。')) return;
    state.send = PaperPreferences.defaults('send');
    state.receive = PaperPreferences.defaults('receive');
    state.device = '';
    actions.apply('send');
    actions.apply('receive');
    renderSettings();
    save();
    text('prefsState', store.status || '已恢复默认收发参数。');
  };
  document.querySelectorAll('[data-close]').forEach(button => {
    button.onclick = () => close(button.dataset.close);
  });
  $('settings').onclick = () => {
    text('prefsState', store.status || (options.remember ? '同一浏览器和文件地址下自动记忆。换设备或换地址前可导出常用配置。' : '已关闭参数记忆，命名的常用配置仍单独保存。'));
    open('prefs');
  };
  $('help').onclick = () => { if (actions.info().running) actions.pause(); open('guide'); };
  $('tools').onclick = () => {
    const {hasTask, reading, live, loading} = actions.info();
    const unavailable = actions.info().editing || hasTask || live || loading || receiver === 'starting';
    for (const id of ['sample', 'trial', 'longTrial', 'bigTrial']) $(id).disabled = unavailable;
    text('trialNote', hasTask ? '请先在播放页选择「更换文件」，再开始新的试传。' :
      unavailable ? '请先暂停扫码或等待当前操作完成。' : '使用当前发送设置生成示例 CSV，实际大小取决于压缩设置。');
    const support = [
      ['本地校验', globalThis.crypto?.subtle], ['相机接口', navigator.mediaDevices?.getUserMedia],
      ['后台线程', globalThis.Worker], ['WASM', actions.wasm], ['压缩', globalThis.CompressionStream],
      ['解压', globalThis.DecompressionStream], ['亮屏', supportedWake], ['振动', supportedVibration]
    ];
    text('environment', support.map(([name, available]) => name + (available ? ' ✓' : ' 不可用')).join('  ·  '));
    visible('inspect', reading ? diagnostics() : hasTask);
    text('inspect', reading ? '查看接收诊断' : '查看播放诊断');
    open('toolbox');
  };
  $('inspect').onclick = () => {
    close('toolbox');
    const target = $(actions.info().reading ? 'rxDiagnostic' : 'txDiagnostic');
    target.open = true;
    target.scrollIntoView?.({block:'center'});
  };
  $('endProbe').onclick = () => { $('probe').checked = false; $('probe').onchange(); };
  function probe() {
    if ($('probe').checked && $('toolbox').open) {
      close('toolbox');
      if (!actions.info().reading) actions.mode(true);
    }
    receive(receiver);
  }
  function startSample() {
    if ($('toolbox').open) close('toolbox');
    if (actions.info().reading) actions.mode(false);
  }

  expandPro();
  renderSettings();
  reportStorage();
  return {busy, save, renderMode, renderSettings, receive, playing, wake, leaveFocus, notify, probe, startSample};
}
