import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator,doc,getFirestore,setDoc,serverTimestamp } from 'firebase/firestore'
if (process.env.GCLOUD_PROJECT !== 'demo-flownest' && process.env.GOOGLE_CLOUD_PROJECT !== 'demo-flownest') throw Error('not demo')
const apps=[]
async function add(name) {
 const app=initializeApp({apiKey:'demo-only',projectId:'demo-flownest'},name);apps.push(app)
 const auth=getAuth(app),db=getFirestore(app)
 connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8080)
 const u=(await createUserWithEmailAndPassword(auth,name+'@flownest.invalid','synthetic-test-123')).user
 await setDoc(doc(db,'users',u.uid),{displayName:name,photoURL:'',public:true,createdAt:serverTimestamp()})
 return {db,uid:u.uid}
}
try{
 const [a,b]=await Promise.all([add('PreviewUserA'),add('PreviewUserB')]);
 for(const [x,y] of [[a,b],[b,a]])await setDoc(doc(x.db,'follows',x.uid+'_'+y.uid),{followerId:x.uid,followeeId:y.uid,createdAt:serverTimestamp()})
}finally{await Promise.all(apps.map(deleteApp))}
