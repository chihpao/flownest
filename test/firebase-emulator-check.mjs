import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, collection, doc, getDoc, getDocs, getFirestore, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'

if (process.env.GCLOUD_PROJECT !== 'demo-flownest' && process.env.GOOGLE_CLOUD_PROJECT !== 'demo-flownest') {
  throw new Error('Only Firebase project demo-flownest is permitted.')
}
let count = 0
const proof = (name) => { ++count; console.log('✓',name) }
const accounts = []
const isDenied = error => error.code === 'permission-denied'
const mkClient = async (name, login = true) => {
  const app = initializeApp({apiKey:'demo-only', projectId:'demo-flownest'},name)
  const auth = getAuth(app)
  const db = getFirestore(app)
  connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true})
  connectFirestoreEmulator(db,'127.0.0.1',8080)
  accounts.push(app)
  const u = login ? (await createUserWithEmailAndPassword(auth,`${name}@flownest.invalid`,'synthetic-test-123')).user : null
  return {db,user:u}
}

try {
  const [a,b,c,guest] = await Promise.all([
    mkClient('alex'),mkClient('bao'),mkClient('casey'),mkClient('visitor',false),
  ])
  const authIds = [a.user.uid,b.user.uid].sort()
  const [aId,bId,cId] = [a.user.uid,b.user.uid,c.user.uid]
  const chatId = authIds.join('_')
  const thread = db => doc(db,'chatThreads',chatId)
  const message = db => doc(db,'messages','demo-first')
  const messages = db => query(collection(db,'messages'),where('chatId','==',chatId),orderBy('timestamp','asc'))
  const threadQuery = (db,uid) => query(collection(db,'chatThreads'),where('participantIds','array-contains',uid),orderBy('updatedAt','desc'))
  const payload = () => ({
    chatId, senderId:aId, receiverId:bId, text:'Synthetic hello', type:'text', share:null, timestamp:serverTimestamp(),
  })
  assert.equal((await getDoc(thread(a.db))).exists(),false)
  await assert.rejects(getDocs(messages(a.db)),isDenied)
  await runTransaction(a.db, async tx => {
    const snapshot = await tx.get(thread(a.db))
    assert.equal(snapshot.exists(),false)
    tx.set(thread(a.db),{
      chatId, participantIds:authIds, lastMessage:'Synthetic hello', lastSenderId:aId,
      lastMessageAt:serverTimestamp(), updatedAt:serverTimestamp(), lastMessageType:'text',
      lastShare:null, unreadCount:{[aId]:0,[bId]:1}, lastReadAt:{[aId]:serverTimestamp()},
      createdAt:serverTimestamp(),
    })
    tx.set(message(a.db),payload())
  })
  proof('First thread and message create atomically using real emulated Firebase auth')
  assert.equal((await getDocs(threadQuery(a.db,aId))).size,1)
  assert.equal((await getDocs(threadQuery(b.db,bId))).size,1)
  assert.equal((await getDocs(messages(a.db))).size,1)
  assert.equal((await getDocs(messages(b.db))).size,1)
  proof('Both participants can query the original thread and message collections')
  await assert.rejects(getDoc(thread(c.db)),isDenied)
  await assert.rejects(getDocs(threadQuery(c.db,aId)),isDenied)
  await assert.rejects(getDocs(messages(c.db)),isDenied)
  await assert.rejects(getDocs(messages(guest.db)),isDenied)
  await assert.rejects(getDoc(message(c.db)),isDenied)
  await assert.rejects(updateDoc(thread(c.db),{lastMessage:'outside synthetic actor'}),isDenied)
  proof('Other synthetic accounts and visitors cannot read or modify participant records')
  await updateDoc(thread(b.db),{
    [`unreadCount.${bId}`]:0,[`lastReadAt.${bId}`]:serverTimestamp(),
  })
  assert.equal((await getDoc(thread(a.db))).data().unreadCount[bId],0)
  await assert.rejects(updateDoc(thread(b.db),{
    [`unreadCount.${aId}`]:0,[`lastReadAt.${aId}`]:serverTimestamp(),
  }),isDenied)
  await assert.rejects(updateDoc(thread(b.db),{participantIds:[...authIds,cId]}),isDenied)
  proof('Marking read affects only own marker; changing chat membership is denied')
  const out = writeBatch(b.db)
  out.set(doc(b.db,'messages','demo-second'),{
    chatId,senderId:bId,receiverId:aId,text:'Synthetic reply',type:'text',share:null,timestamp:serverTimestamp(),
  })
  out.set(thread(b.db),{
    lastMessage:'Synthetic reply',lastSenderId:bId,lastMessageAt:serverTimestamp(),updatedAt:serverTimestamp(),
    lastMessageType:'text',unreadCount:{[aId]:1,[bId]:0},lastReadAt:{[bId]:serverTimestamp()},
  },{merge:true})
  await out.commit()
  assert.equal((await getDocs(messages(a.db))).size,2)
  proof('Second participant can reply and message list updates logically')
  const sessId='guest_'+aId+'_synthetic-idempotent'
  const sess=doc(a.db,'sessions',sessId)
  const session={ownerId:aId,title:'Synthetic session',finishedAt:serverTimestamp(),source:'guest'}
  await setDoc(sess,session)
  await setDoc(sess,session)
  assert.equal((await getDocs(query(collection(a.db,'sessions'),where('ownerId','==',aId),orderBy('finishedAt','desc')))).size,1)
  await assert.rejects(getDoc(doc(b.db,'sessions',sessId)),isDenied)
  await assert.rejects(updateDoc(sess,{ownerId:bId}),isDenied)
  proof('Cloud session owner is immutable, private, and same deterministic ID stays a single record')
  const quota = doc(a.db,'avatarGenerationQuota',aId)
  const results = await Promise.allSettled([setDoc(quota,{lastRequestAt:serverTimestamp()}),setDoc(quota,{lastRequestAt:serverTimestamp()})])
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(results.filter(x=>x.status==='rejected'&&isDenied(x.reason)).length,1)
  await assert.rejects(setDoc(doc(c.db,'avatarGenerationQuota',bId),{lastRequestAt:serverTimestamp()}),isDenied)
  proof('Concurrent per-account avatar requests give one quota grant; other accounts cannot write that quota')
  const token=await b.user.getIdToken()
  const endpoint='http://127.0.0.1:8080/v1/projects/demo-flownest/databases/(default)/documents:commit'
  async function quotaREST() {
    return fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({
      writes:[{update:{name:'projects/demo-flownest/databases/(default)/documents/avatarGenerationQuota/'+bId,fields:{}},
        updateTransforms:[{fieldPath:'lastRequestAt',setToServerValue:'REQUEST_TIME'}]}],
    })})
  }
  const rest=await Promise.all([quotaREST(),quotaREST()])
  assert.deepEqual(rest.map(x=>x.status).sort(),[200,403])
  proof('Real REST quota commit with a Firebase ID token applies across simultaneous requests')
  const profile=doc(a.db,'users',aId)
  const testAvatar='data:image/jpeg;base64,/9j/aGVsbG8='
  await setDoc(profile,{photoURL:'https://example.invalid/original.png',avatarDataUrl:testAvatar})
  assert.equal((await getDoc(profile)).data().photoURL,'https://example.invalid/original.png')
  await assert.rejects(updateDoc(profile,{avatarDataUrl:'data:image/png;base64,improper'}),isDenied)
  await assert.rejects(updateDoc(profile,{avatarDataUrl:'data:image/jpeg;base64,/9j/'+'A'.repeat(25_000)}),isDenied)
  proof('Avatar persistence preserves original photo and rejects invalid type or oversized data')
  console.log('Verified',count,'synthetic Firebase emulator scenarios')
} finally {
  await Promise.all(accounts.map(deleteApp))
}
