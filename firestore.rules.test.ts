import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const activePath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
const rulesText = fs.readFileSync(activePath, 'utf8');

test('Dirty Dozen & Eight Pillars structural invariants are present in rules', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /incoming\(\)\.role == 'customer'/);
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /resource\.data\.ownerId == request\.auth\.uid/);
  assert.match(rulesText, /existing\(\)\.status != 'delivered'/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesText, /isValidId\(/);
  assert.match(rulesText, /request\.time/);
});
