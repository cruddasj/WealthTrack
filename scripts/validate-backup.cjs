const Ajv = require('ajv');
const fs = require('node:fs');
const validate = new Ajv({ format: 'full' }).compile(require('../schemas/financial-data-v1.schema.json'));

function checkBackup(data) {
  if (!validate(data)) {
    const error = validate.errors[0];
    return `${error.dataPath || 'backup'} ${error.message}`;
  }
  const ids = new Set(data.profiles.map(p => String(p.id)));
  if (ids.size !== data.profiles.length) return 'Duplicate profile ID';
  if (!ids.has(String(data.activeProfileId))) return 'Unknown active profile';
  for (const profile of data.profiles) {
    const keys = new Set(profile.assets.map(a => a.assetKey.toLowerCase()));
    if (keys.size !== profile.assets.length) return 'Duplicate asset key in profile';
  }
  return null;
}

module.exports = checkBackup;
if (require.main === module) {
  try {
    const error = checkBackup(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
    if (error) {
      console.error(error);
      process.exitCode = 1;
    } else console.log('Valid WealthTrack v1 backup');
  } catch {
    console.error('Provide a readable, unencrypted JSON file.');
    process.exitCode = 1;
  }
}
