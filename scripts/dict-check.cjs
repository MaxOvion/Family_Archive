// Проверяет зеркальность ключей ru/en в словаре и ищет русские строки внутри en.
const fs = require('fs');
const src = fs.readFileSync('src/i18n/dict.ts', 'utf8');

const ruStart = src.indexOf('ru: {');
const enStart = src.indexOf('en: {');
const ruBody = src.slice(ruStart, enStart);
const enBody = src.slice(enStart);

const keys = (body) => [...body.matchAll(/'([^']+)':\s*'/g)].map((m) => m[1]);
const ruKeys = keys(ruBody);
const enKeys = keys(enBody);

const ruSet = new Set(ruKeys);
const enSet = new Set(enKeys);

const onlyRu = ruKeys.filter((k) => !enSet.has(k));
const onlyEn = enKeys.filter((k) => !ruSet.has(k));
const dupRu = ruKeys.filter((k, i) => ruKeys.indexOf(k) !== i);
const dupEn = enKeys.filter((k, i) => enKeys.indexOf(k) !== i);

// Русские значения внутри en-секции.
const cyrInEn = [...enBody.matchAll(/'([^']+)':\s*'([^']*[\u0400-\u04FF][^']*)'/g)].map((m) => m[1] + ' = ' + m[2]);

console.log('ru keys:', ruKeys.length, '| en keys:', enKeys.length);
console.log('only in ru:', onlyRu.length, onlyRu.slice(0, 20));
console.log('only in en:', onlyEn.length, onlyEn.slice(0, 20));
console.log('duplicates ru:', dupRu.length, dupRu.slice(0, 10));
console.log('duplicates en:', dupEn.length, dupEn.slice(0, 10));
console.log('cyrillic values inside en:', cyrInEn.length);
cyrInEn.slice(0, 30).forEach((l) => console.log('  ' + l));
