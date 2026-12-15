use super::*;
use rusqlite::{params, Connection, OptionalExtension};
fn accounts(app: &AppHandle) -> Result<Connection, String> {
    let db = Connection::open(dir(app)?.join("accounts.db")).map_err(err)?;
    db.execute_batch("PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, envelope TEXT NOT NULL, legacy TEXT UNIQUE)").map_err(err)?;
    Ok(db)
}
#[tauri::command]
pub fn account(app: AppHandle, id: String) -> Result<Option<String>, String> {
    accounts(&app)?
        .query_row("SELECT envelope FROM accounts WHERE id=?", [id], |r| {
            r.get(0)
        })
        .optional()
        .map_err(err)
}
#[tauri::command]
pub fn put_account(
    app: AppHandle,
    id: String,
    envelope: String,
    previous: Option<String>,
    first: String,
) -> Result<(), String> {
    let db = accounts(&app)?;
    let count=if let Some(old)=previous{
 db.execute("UPDATE accounts SET envelope=? WHERE id=? AND envelope=?",params![envelope,id,old])
 }else{
 db.execute("INSERT OR IGNORE INTO accounts SELECT ?,?,CASE WHEN NOT EXISTS(SELECT 1 FROM accounts) THEN ? ELSE NULL END",params![id,envelope,first])
 }.map_err(err)?;
    if count != 1 {
        return Err("Account changed. Sign in again.".into());
    }
    Ok(())
}
// The first account keeps the original database and audio in place.
pub fn folder(app: &AppHandle, space: &str) -> Result<PathBuf, String> {
    if space.len() != 36 || !space.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
        return Err("Invalid workspace".into());
    }
    let legacy: bool = accounts(app)?
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM accounts WHERE legacy=?)",
            [space],
            |r| r.get(0),
        )
        .map_err(err)?;
    if legacy {
        return dir(app);
    }
    let p = dir(app)?.join("workspaces").join(space);
    std::fs::create_dir_all(&p).map_err(err)?;
    Ok(p)
}
fn open(app: &AppHandle, space: &str) -> Result<Connection, String> {
    let db = Connection::open(folder(app, space)?.join("stoked.db")).map_err(err)?;
    db.execute_batch("PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS semantic(body TEXT PRIMARY KEY, v BLOB); CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY,data TEXT); CREATE VIRTUAL TABLE IF NOT EXISTS quotes USING fts5(body,meeting UNINDEXED,idx UNINDEXED); CREATE TABLE IF NOT EXISTS vectors(id INTEGER PRIMARY KEY,v BLOB);").map_err(err)?;
    Ok(db)
}
#[tauri::command]
pub fn load(app: AppHandle, space: String) -> Result<Option<String>, String> {
    open(&app, &space)?
        .query_row("SELECT data FROM workspace WHERE id=1", [], |r| r.get(0))
        .optional()
        .map_err(err)
}
// Signed feature hashing keeps the offline index available without a model.
fn embedding(text: &str) -> Vec<u8> {
    let mut v = [0f32; 384];
    for word in text
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|s| !s.is_empty())
    {
        let hash = word
            .bytes()
            .fold(2166136261u32, |h, b| (h ^ b as u32).wrapping_mul(16777619));
        v[hash as usize % 384] += if hash >> 31 == 0 { 1. } else { -1. };
    }
    v.iter().flat_map(|n| n.to_le_bytes()).collect()
}
#[tauri::command]
pub async fn save(
    app: AppHandle,
    space: String,
    data: String,
    reindex: bool,
    wipe: bool,
    append: Option<String>,
) -> Result<(), String> {
    let mut db = open(&app, &space)?;
    let tx = db.transaction().map_err(err)?;
    tx.execute("REPLACE INTO workspace VALUES(1,?)", [&data])
        .map_err(err)?;
    let state: Value = serde_json::from_str(&data).map_err(err)?;
    // Capture writes exactly one new line. Rebuild on load, deletion or retention.
    if let Some(id) = append.filter(|_| !wipe && reindex) {
        let lines = state["meetings"]
            .as_array()
            .and_then(|rows| rows.iter().find(|m| m["id"] == id))
            .and_then(|m| m["lines"].as_array())
            .ok_or("Unknown meeting")?;
        let text = lines
            .last()
            .and_then(|q| q["text"].as_str())
            .ok_or("Missing quote")?;
        tx.execute(
            "INSERT INTO quotes(body,meeting,idx) VALUES(?,?,?)",
            params![text, id, lines.len() - 1],
        )
        .map_err(err)?;
        tx.execute(
            "INSERT INTO vectors VALUES(?,?)",
            params![tx.last_insert_rowid(), embedding(text)],
        )
        .map_err(err)?;
        return tx.commit().map_err(err);
    }
    if reindex || wipe {
        tx.execute_batch("DELETE FROM quotes; DELETE FROM vectors;")
            .map_err(err)?;
        for m in state["meetings"].as_array().ok_or("Invalid workspace")? {
            for (i, q) in m["lines"]
                .as_array()
                .ok_or("Invalid transcript")?
                .iter()
                .enumerate()
            {
                let body = q["text"].as_str().unwrap_or_default();
                tx.execute(
                    "INSERT INTO quotes(body,meeting,idx) VALUES(?,?,?)",
                    params![body, m["id"].as_str(), i],
                )
                .map_err(err)?;
                let id = tx.last_insert_rowid();
                tx.execute(
                    "INSERT INTO vectors VALUES(?,?)",
                    params![id, embedding(body)],
                )
                .map_err(err)?;
            }
        }
    }
    if reindex || wipe {
        tx.execute(
            "DELETE FROM semantic WHERE body NOT IN (SELECT body FROM quotes)",
            [],
        )
        .map_err(err)?;
    }
    tx.commit().map_err(err)?;
    if wipe {
        db.execute_batch("VACUUM").map_err(err)?;
    }
    if reindex || wipe {
        for entry in std::fs::read_dir(folder(&app, &space)?)
            .map_err(err)?
            .flatten()
        {
            let path = entry.path();
            if path.file_stem().and_then(|s| s.to_str()).is_some_and(|s| {
                s.len() == 36 && s.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
            }) && path.extension().is_some_and(|x| x == "wav")
                && !state["meetings"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|m| m["id"].as_str() == path.file_stem().and_then(|s| s.to_str()))
            {
                std::fs::remove_file(path).map_err(err)?;
            }
        }
    }
    Ok(())
}
#[tauri::command]
pub async fn search(
    app: AppHandle,
    space: String,
    query: String,
    scope: String,
    semantic: bool,
) -> Result<Vec<(String, usize)>, String> {
    let db = open(&app, &space)?;
    let lexical = ranked(&db, &query, &scope)?;
    if !semantic {
        return Ok(lexical);
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(90))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(err)?;
    let mut missing=db.prepare("SELECT DISTINCT body FROM quotes WHERE (?1='' OR meeting=?1) AND body NOT IN (SELECT body FROM semantic)").map_err(err)?.query_map([&scope],|r|r.get::<_,String>(0)).map_err(err)?.collect::<Result<Vec<_>,_>>().map_err(err)?;
    missing.push(query);
    let mut needle = Vec::new();
    for batch in missing.chunks(32) {
        let v: Value = client
            .post("http://127.0.0.1:11434/api/embed")
            .json(&json!({"model":"nomic-embed-text","input":batch}))
            .send()
            .await
            .map_err(err)?
            .error_for_status()
            .map_err(err)?
            .json()
            .await
            .map_err(err)?;
        let vectors = v["embeddings"].as_array().ok_or("Missing embeddings")?;
        if vectors.len() != batch.len() {
            return Err("Embedding count mismatch".into());
        }
        for (text, vector) in batch.iter().zip(vectors) {
            let values: Vec<f32> = serde_json::from_value(vector.clone()).map_err(err)?;
            needle = values.into_iter().flat_map(f32::to_le_bytes).collect();
            db.execute("INSERT OR IGNORE INTO semantic SELECT ?1,?2 WHERE EXISTS (SELECT 1 FROM quotes WHERE body=?1)",params![text,needle]).map_err(err)?;
        }
    }
    let mut result = Vec::new();
    let mut stmt=db.prepare("SELECT meeting,idx FROM quotes JOIN semantic USING(body) WHERE (?1='' OR meeting=?1) ORDER BY vec_distance_cosine(v,?2) LIMIT 8").map_err(err)?;
    let nearest = stmt
        .query_map(params![scope, needle], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(err)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(err)?;
    for pair in lexical.into_iter().zip(nearest) {
        for item in [pair.0, pair.1] {
            if !result.contains(&item) {
                result.push(item)
            }
        }
    }
    result.truncate(8);
    Ok(result)
}
fn ranked(db: &Connection, query: &str, scope: &str) -> Result<Vec<(String, usize)>, String> {
    let terms = query
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.len() > 1)
        .take(32)
        .map(|w| format!("\"{w}\""))
        .collect::<Vec<_>>()
        .join(" OR ");
    if terms.is_empty() {
        return Ok(vec![]);
    }

    let mut stmt=db.prepare("WITH hits AS (SELECT rowid,rank FROM quotes WHERE quotes MATCH ?1) SELECT meeting,idx FROM quotes q JOIN vectors v ON q.rowid=v.id LEFT JOIN hits h ON h.rowid=q.rowid WHERE (?3='' OR meeting=?3) ORDER BY h.rank IS NULL, h.rank, vec_distance_cosine(v.v,?2) LIMIT 8").map_err(err)?;
    let rows = stmt
        .query_map(params![terms, embedding(&query), scope], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })
        .map_err(err)?;
    rows.collect::<Result<_, _>>().map_err(err)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sqlite_retrieval() {
        unsafe {
            rusqlite::ffi::sqlite3_auto_extension(Some(std::mem::transmute(
                sqlite_vec::sqlite3_vec_init as *const (),
            )))
        };
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE VIRTUAL TABLE quotes USING fts5(body,meeting UNINDEXED,idx UNINDEXED); CREATE TABLE vectors(id INTEGER PRIMARY KEY,v BLOB);INSERT INTO quotes VALUES('Pricing decision','A',0),('SSO price','B',1)").unwrap();
        db.execute(
            "INSERT INTO vectors VALUES(1,?),(2,?)",
            params![embedding("Pricing decision"), embedding("SSO price")],
        )
        .unwrap();
        assert_eq!(ranked(&db, "SSO", "").unwrap()[0], ("B".into(), 1));
        assert_eq!(ranked(&db, "SSO", "A").unwrap(), vec![("A".into(), 0)]);
    }
}
