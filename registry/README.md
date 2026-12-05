# Prime Hunt registry
The static game defaults to an IndexedDB ledger unique to each browser. No account, cloud writes, or shared firsts in this mode.

For a shared ledger, use a **dedicated Firebase project**, not another application's project. Deploying the two callable Functions requires Blaze billing. No billing account or existing project is configured here. Do not deploy the deny-all Firestore rules to a shared application project.

1. Enable Firestore, Firebase Authentication anonymous sign-in, and reCAPTCHA Enterprise App Check on the web app. Restrict the App Check site key to the approved domain and add that domain to Auth's authorized list.
2. Install the dependencies in `registry/functions`. Test first in the Emulator Suite or a dedicated staging project. Keep production App Check enabled.
3. Deploy Firestore rules and the two Functions from the registry directory, passing the dedicated project ID explicitly. Configure budget alerts and review quota/abuse safeguards before sharing the page.
4. Set `huntFirebaseConfig` in `hunt-config.js` to the public web app configuration and public reCAPTCHA Enterprise site key. Never add private service credentials. Confirm that two browsers competing for the same proven value yield exactly one first and that direct Firestore client reads and writes are denied.

The backend re-proves each claim independently of the UI, rejects loaded catalog matches, and claims a canonical decimal ID in a transaction. Public results contain only the prime and timestamp. The anonymous account ID is used only in a private rate-limit record. Anonymous limits do not substitute for monitoring public abuse.
