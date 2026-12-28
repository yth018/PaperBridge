const {resolve} = require('node:path');
const root = resolve(__dirname, '..');
const source = name => resolve(root, 'src', name);
function page(version) {
  const dir = version === '2.2' ? root : resolve(root, 'releases', 'v' + version);
  return resolve(dir, 'PaperBridge-v' + version + '.html');
}
module.exports = {source, page};
