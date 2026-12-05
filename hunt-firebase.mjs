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
  const loginLink=auth.isSignInWithEmailLink(identity,location.href)?location.href:null;
  const emailKey='prime-hunt-signin-email';
  async function completeSignIn(email){
    if(!loginLink)throw Error('Open the sign-in link from your email first.');
    await auth.signInWithEmailLink(identity,email,loginLink);
    try{localStorage.removeItem(emailKey);}catch{}
    const url=new URL(location.href);
    for(const p of ['apiKey','mode','oobCode','continueUrl','lang','tenantId'])url.searchParams.delete(p);
    history.replaceState(null,'',url);
  }
  let pending=!!loginLink;
  if(loginLink){
    let saved=null;
    try{saved=localStorage.getItem(emailKey);}catch{}
    if(saved)try{await completeSignIn(saved);pending=false;}catch{}
  }
  if(!identity.currentUser)await auth.signInAnonymously(identity);
  const service=functions.getFunctions(project,config.region||'us-central1');
  const list=functions.httpsCallable(service,'primeHuntList');
  const claim=functions.httpsCallable(service,'primeHuntClaim');
  const hideEmail=functions.httpsCallable(service,'primeHuntHideEmail');
  const certificate=functions.httpsCallable(service,'primeHuntCertificate');
  const atlas=functions.httpsCallable(service,'primeHuntAtlas');
  return {shared:true,
    get email(){return identity.currentUser?.emailVerified?identity.currentUser.email:null;},
    get pendingSignIn(){return pending;},
    async signIn(email,returnUrl){
      if(pending){await completeSignIn(email);pending=false;return true;}
      await auth.sendSignInLinkToEmail(identity,email,{url:returnUrl.href,handleCodeInApp:true});
      try{localStorage.setItem(emailKey,email);}catch{}
      return false;
    },
    async signOut(){await auth.signOut(identity);await auth.signInAnonymously(identity);},
    async list(){return (await list()).data.records;},
    async certificate(prime){return (await certificate({prime})).data.certificate;},
    async atlas(data={}){return (await atlas(data)).data;},
    async hideEmail(prime){await hideEmail({prime});},
    async claim(prime,profile){return (await claim({prime,...profile})).data;}};
}
