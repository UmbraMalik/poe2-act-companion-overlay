import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { createI18n, translate } from '../src/i18n/translations';
import { translateSystemText, formatLogWatcherStatus, formatZoneMatcherReason } from '../src/i18n/runtime';
import { readText } from './helpers/loadJson';

// Read actual dictionaries to detect missing values masked by runtime fallback.
function parse(path: string) {
  return ts.createSourceFile(path, readText(path), ts.ScriptTarget.Latest, true);
}
function visit(node: ts.Node, callback: (node: ts.Node) => void): void {
  callback(node);
  ts.forEachChild(node, child => visit(child, callback));
}
const dictionaries = { ru: new Map<string,string>(), en: new Map<string,string>() };
function propertyName(property: ts.PropertyAssignment): string {
  assert.ok(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name));
  return property.name.text;
}
function flatten(object: ts.ObjectLiteralExpression, prefix: string, out: Map<string,string>) {
  for (const prop of object.properties) {
    assert.ok(ts.isPropertyAssignment(prop));
    const key = prefix + propertyName(prop);
    if (ts.isObjectLiteralExpression(prop.initializer)) flatten(prop.initializer, `${key}.`, out);
    else {
      assert.ok(ts.isStringLiteralLike(prop.initializer), key);
      out.set(key, prop.initializer.text);
    }
  }
}
for (const [path, name] of [['src/i18n/translations.ts','baseTranslations'], ['src/i18n/translation-overrides.ts','translationOverrides']]) {
  visit(parse(path), node => {
    if (!ts.isVariableDeclaration(node) || node.name.getText() !== name) return;
    const initializer = node.initializer!;
    const tree = ts.isSatisfiesExpression(initializer) ? initializer.expression : initializer;
    assert.ok(ts.isObjectLiteralExpression(tree));
    for (const property of tree.properties) {
      assert.ok(ts.isPropertyAssignment(property));
      const lang = propertyName(property);
      assert.ok(lang === 'ru' || lang === 'en');
      assert.ok(ts.isObjectLiteralExpression(property.initializer));
      flatten(property.initializer, '', dictionaries[lang]);
    }
  });
}
function placeholders(value: string) {
  return [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
}

test('UI dictionaries have direct bilingual values and matching interpolation parameters', () => {
  assert.ok(dictionaries.ru.size > 0);
  assert.deepEqual([...dictionaries.ru.keys()].sort(), [...dictionaries.en.keys()].sort());
  for (const [key, ru] of dictionaries.ru) {
    const en = dictionaries.en.get(key)!;
    assert.ok(ru.trim() && en.trim(), key);
    assert.doesNotMatch(en, /[А-Яа-яЁё]/, key);
    assert.deepEqual(placeholders(ru), placeholders(en), key);
    assert.equal(translate('ru', key), ru, key);
    assert.equal(translate('en', key), en, key);
    const params = Object.fromEntries(placeholders(ru).map(k => [k, `TEST_${k}`]));
    for (const lang of ['ru','en'] as const) {
      assert.equal(createI18n(lang).t(key, params), dictionaries[lang].get(key)!.replace(/\{(\w+)\}/g, (_, k: string) => params[k]), key);
    }
  }
});
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sources(path) : /\.tsx?$/.test(path) && !path.endsWith('.d.ts') ? [path] : [];
  });
}
function literalKeys(expression: ts.Expression): string[] {
  if (ts.isStringLiteralLike(expression)) return [expression.text];
  if (ts.isConditionalExpression(expression)) return [...literalKeys(expression.whenTrue), ...literalKeys(expression.whenFalse)];
  return [];
}
test('Literal UI translation calls and conditional branches resolve in both dictionaries', () => {
  const seen = new Set<string>();
  for (const path of sources('src')) visit(parse(path), node => {
    if (!ts.isCallExpression(node)) return;
    const name = node.expression.getText();
    const arg = /(^|\.)t$/.test(name) ? node.arguments[0] : /(^|\.)translate$/.test(name) ? node.arguments[1] : undefined;
    if (!arg) return;
    for (const key of literalKeys(arg)) {
      assert.ok(dictionaries.ru.has(key) && dictionaries.en.has(key), `${path}: ${key}`);
      seen.add(key);
    }
  });
  assert.ok(seen.size > 0);
});

test('System log and update messages switch languages without changing unknown diagnostic text', () => {
  const pairs = [
    ['Ожидание лог-файла','Waiting for the log file','system.logWatcher.waiting'],
    ['Лог-файл не найден','Log file not found','system.logWatcher.missing'],
    ['Ошибка чтения лог-файла','Error reading the log file','system.logWatcher.readError'],
    ['Не удалось скачать обновление.','Could not download the update.','system.autoUpdate.downloadFailed'],
    ['В релизе не найден установщик.','The installer was not found in the release.','system.autoUpdate.installerNotFound']
  ];
  for (const [ru,en,key] of pairs) for (const language of ['ru','en'] as const) {
    for (const input of [ru,en]) assert.equal(translateSystemText(input,language),translate(language,key));
  }
  for (const language of ['ru','en'] as const) {
    assert.equal(translateSystemText('EACCES: Client.txt',language),'EACCES: Client.txt');
    for (const status of ['ready','missing','error','idle'] as const) assert.equal(formatLogWatcherStatus(status,language),translate(language,`system.logWatcherStatus.${status}`));
    for (const reason of ['zone_ru','zone_en','alias','internal_area','none'] as const) assert.equal(formatZoneMatcherReason(reason,language),translate(language,`matcherReasons.${reason}`));
  }
});

test('Saved-run and PNG export notices store language-neutral identities and render with current language', () => {
  const page = readText('src/renderer/pages/CompanionPage.tsx');
  const feedback = readText('src/renderer/CompanionFeedback.tsx');
  const share = readText('src/renderer/RunSharePanel.tsx');
  for (const name of ['runSavedNotice','runResetNotice','runSavedAndResetNotice','runRestoredNotice','runDeletedNotice']) {
    const key = `companion.${name}`;
    assert.ok(page.includes(`showRunSaveNotice('${key}')`), key);
    assert.notEqual(translate('ru',key),translate('en',key),key);
  }
  assert.match(feedback,/translate\(language, saveNotice\)/);
  assert.match(share,/setMessage\(ok \? action : 'cancelled'\)/);
  assert.match(share,/setMessage\('failed'\)/);
  assert.ok(share.includes('translate(language, `runShareMessage.${message}`)'));
  for (const action of ['copy','save','discord','telegram','reddit','cancelled','failed']) {
    const key = `runShareMessage.${action}`;
    assert.ok(dictionaries.ru.has(key) && dictionaries.en.has(key), key);
    assert.notEqual(translate('ru',key),translate('en',key),key);
  }
});

test('Unsupported potion is absent from shipped campaign data and display dictionaries', () => {
  for (const dir of ['src/data','src/i18n']) for (const name of readdirSync(dir).filter(name => name.endsWith('.json'))) {
    assert.doesNotMatch(readText(join(dir,name)), /сульфит|sulphite/i, name);
  }
});
