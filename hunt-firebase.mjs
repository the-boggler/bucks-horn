export async function connectFirebase(config){
  const cdn='https://www.gstatic.com/firebasejs/11.10.0/';
  const [app,auth,check,functions]=await Promise.all([
    import(cdn+'firebase-app.js'),import(cdn+'firebase-auth.js'),
    import(cdn+'firebase-app-check.js'),import(cdn+'firebase-functions.js'),
  ]);
  const project=app.initializeApp(config.firebase,'prime-hunt');
  check.initializeAppCheck(project,{provider:new check.ReCaptchaEnterpriseProvider(config.appCheckSiteKey),isTokenAutoRefreshEnabled:true});
  const identity=auth.getAuth(project);
  await identity.authStateReady();
  if(!identity.currentUser)await auth.signInAnonymously(identity);
  const service=functions.getFunctions(project,config.region||'us-central1');
  const list=functions.httpsCallable(service,'primeHuntList');
  const claim=functions.httpsCallable(service,'primeHuntClaim');
  return {shared:true,async list(){return (await list()).data.records;},async claim(prime){return (await claim({prime})).data;}};
}
