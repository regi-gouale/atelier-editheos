"""Repeat SQLite backup/restore of a local fictitious Wrangler D1 database.
Usage: python3 scripts/test-local-backup.py .wrangler/state ../evidence/backup
No remote access. The destination must be new; never replaces a source file.
"""
import hashlib
import json
from pathlib import Path
import sqlite3
import sys

source, output = map(lambda s: Path(s).resolve(), sys.argv[1:])
assert source.name == 'state' and source.parent.name == '.wrangler', 'Local Wrangler state only'
files = [p for p in (source/'v3/d1/miniflare-D1DatabaseObject').glob('*.sqlite') if p.name != 'metadata.sqlite']
assert len(files) == 1, 'Expected one local D1 database'
output.mkdir(parents=True, exist_ok=False)

def snapshot(db):
    assert db.execute('PRAGMA integrity_check').fetchall() == [('ok',)]
    assert db.execute('PRAGMA foreign_key_check').fetchall() == []
    tables = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")]
    result = {}
    for table in tables:
        quoted = '"' + table.replace('"', '""') + '"'
        rows = sorted(json.dumps(r, ensure_ascii=False, default=str) for r in db.execute(f'SELECT * FROM {quoted}'))
        result[table] = {'rows': len(rows), 'sha256': hashlib.sha256('\n'.join(rows).encode()).hexdigest()}
    schema = db.execute("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY type,name").fetchall()
    return {'tables': result, 'schema': schema}

with sqlite3.connect(f'file:{files[0]}?mode=ro', uri=True) as db:
    expected = snapshot(db)
    assert expected['tables']['chapters']['rows'] >= 2
    assert db.execute('SELECT count(*) FROM chapters WHERE rich_document IS NOT NULL').fetchone()[0] > 0
    assert db.execute('SELECT count(*) FROM chapter_revisions').fetchone()[0] > 0
    backup = output/'backup.sqlite'
    with sqlite3.connect(backup) as dest:
        db.backup(dest)
        assert snapshot(dest) == expected

for cycle in (1, 2):
    target = output/f'restored-{cycle}'/files[0].relative_to(source)
    target.parent.mkdir(parents=True)
    with sqlite3.connect(backup) as saved, sqlite3.connect(target) as restored:
        saved.backup(restored)
        assert snapshot(restored) == expected
        # SQL guard is present and actively prevents plain overwrites after restore.
        mutation = restored.execute('SELECT space_id,actor_id,chapter_id FROM manuscript_mutations WHERE rich_document IS NOT NULL LIMIT 1').fetchone()
        assert mutation
        try:
            restored.execute("INSERT INTO manuscript_mutations(space_id,actor_id,mutation_id,chapter_id,fingerprint,expected_revision,content,word_count,count_version,origin) VALUES(?,?, 'rollback-probe',?,'probe',0,'loss',1,'whitespace-v1','writing')", mutation)
        except sqlite3.IntegrityError as e:
            assert 'RICH_DOCUMENT_REQUIRED' in str(e), str(e)
        else:
            raise AssertionError('Plain overwrite accepted')
        restored.rollback()
        assert snapshot(restored) == expected
    print(f'cycle {cycle}: exact tables/schema, integrity/FK checks and active overwrite guard OK')
(output/'comparison.json').write_text(json.dumps(expected, ensure_ascii=False, indent=2))
print(f'{len(expected["tables"])} tables compared; restored-2 can be passed to wrangler --persist-to')
