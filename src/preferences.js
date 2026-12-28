// A settings file contains only named, validated playback or camera parameters.
// Camera identifiers are kept on this device. Never serialize DOM nodes, files or passwords.
const PaperPreferences = (() => {
  'use strict';
  const key = 'paperbridge.preferences.v2';
  const schemas = {
    send: {
      planes: [1, 2], lanes: [4, 1], size: [1600, 320, 600, 800, 920, 1200, 1400],
      speed: [10, 1, 2, 3, 4, 5, 6, 8], cadence: ['auto', 'pair', 'sync', 'stagger'],
      fountain: [true, false], zip: [true, false], lock: [false, true], autoFull: [false, true]
    },
    receive: {
      quality: ['1080-30', '2160-30', '1080-60', '720-30', '720-60'],
      engine: ['auto', 'fixed2', 'fixed3', 'classic'],
      acquire: ['auto', 'frame', 'gpu', 'scaled', 'classic']
    },
    options: {
      pro: [false, true], awake: [true, false], vibrate: [true, false],
      remember: [true, false], persist: [true, false], txAuto: [true, false], rxAuto: [true, false]
    }
  };
  const defaults = side => Object.fromEntries(Object.entries(schemas[side]).map(([k,v]) => [k,v[0]]));
  function validated(side, data) {
    if (!data || !Object.hasOwn(schemas, side)) throw Error('不支持的配置类型。');
    const clean = {};
    for (const [field, values] of Object.entries(schemas[side])) {
      if (!values.includes(data[field])) throw Error('配置参数缺失或超出范围。');
      clean[field] = data[field];
    }
    if (side === 'send' && (clean.planes === 2 && clean.size === 1600 || clean.planes === 1 && clean.size === 1400)) {
      throw Error('编码与密度不匹配。');
    }
    return clean;
  }
  function profile(item) {
    if (!item || !['send', 'receive'].includes(item.side)) throw Error('不支持的配置类型。');
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > 24 || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)) {
      throw Error('请使用 1 至 24 个字符的配置名称。');
    }
    return {name, side: item.side, values: validated(item.side, item.values)};
  }
  const maxProfiles = 50;
  function create() {
    const state = {send: defaults('send'), receive: defaults('receive'), options: defaults('options'), device: '', profiles: []};
    let storage, status = '';
    try {
      storage = window.localStorage;
      const raw = storage.getItem(key);
      if (raw) {
        const saved = JSON.parse(raw);
        // Preferences saved before 2.2 do not have the local tuning switches.
        state.options = validated('options', {txAuto:true,rxAuto:true,...saved.options});
        if (state.options.remember) {
          state.send = validated('send', saved.send);
          state.receive = validated('receive', saved.receive);
          if (typeof saved.device === 'string' && saved.device.length <= 512) state.device = saved.device;
        }
        if (Array.isArray(saved.profiles)) state.profiles = saved.profiles.slice(0, maxProfiles).map(profile);
      }
    } catch {
      status = storage ? '上次的部分设置无法读取，请核对参数。' : '本地偏好存储不可用，设置仅本次有效。';
    }
    function save() {
      try {
        const saved = {options: validated('options', state.options), profiles: state.profiles.map(profile)};
        if (state.options.remember) {
          saved.send = validated('send', state.send);
          saved.receive = validated('receive', state.receive);
          saved.device = state.device;
        }
        storage.setItem(key, JSON.stringify(saved));
        status = '';
      } catch {
        status = '无法写入本地偏好，修改仅本次有效。请导出常用配置。';
      }
    }
    function add(item, replace = false) {
      const clean = profile(item);
      const at = state.profiles.findIndex(p => p.side === clean.side && p.name === clean.name);
      if (at !== -1 && !replace) return false;
      if (at !== -1) state.profiles[at] = clean;
      else {
        if (state.profiles.length >= maxProfiles) throw Error('最多保存 50 个配置，请先移除不用的配置。');
        state.profiles.push(clean);
      }
      save();
      return true;
    }
    function exportText() {
      return JSON.stringify({format: 'PaperBridge/2', profiles: state.profiles.map(profile)}, null, 2);
    }
    function importText(text) {
      let data;
      try { data = JSON.parse(text); } catch { throw Error('请导入纸桥导出的 JSON 配置文件。'); }
      if (data?.format !== 'PaperBridge/2' || !Array.isArray(data.profiles) ||
          !data.profiles.length || data.profiles.length > maxProfiles) throw Error('没有可导入的纸桥配置。');
      const merged = state.profiles.slice();
      for (const entry of data.profiles.map(profile)) {
        if (merged.some(p => p.name === entry.name && p.side === entry.side)) continue;
        merged.push(entry);
      }
      if (merged.length > maxProfiles) throw Error('合并后超过 50 个配置，未导入。');
      const count = merged.length - state.profiles.length;
      state.profiles = merged;
      save();
      return {count, skipped: data.profiles.length - count};
    }
    return {state, save, add, exportText, importText, get status() { return status; }};
  }
  return {create, defaults, validated};
})();
