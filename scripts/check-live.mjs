import assert from 'node:assert/strict';
const origin=process.env.RETRIEVE_TEST_URL,expected=process.env.RETRIEVE_EXPECTED_COMMIT;
if(!origin)throw new Error('RETRIEVE_TEST_URL is required');
let health;
for(let i=0;i<45;i++){
 try{const r=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(10000)});if(r.ok){const value=await r.json();if(!expected||value.commit===expected){health=value;break;}}}catch{}
 await new Promise(resolve=>setTimeout(resolve,4000));
}
assert(health,'The expected production deployment did not become healthy');assert.equal(health.database_configured,true);
const home=await fetch(origin);assert.equal(home.status,200);assert((await home.text()).includes('Find it again.'));
const records=await fetch(origin+'/api/records');assert.equal(records.status,401);assert((await records.json()).error.includes('Bearer'));
const oneDrive=await fetch(origin+'/api/onedrive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'connect'})});assert.equal(oneDrive.status,401);assert((await oneDrive.json()).error.includes('Sign in'));
const suggestions=await fetch(origin+'/api/suggest-fields',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true})});assert.equal(suggestions.status,401);assert((await suggestions.json()).error.includes('Sign in'));
console.log('PASS: public production page, configured backend, and application API authentication for '+health.commit);
