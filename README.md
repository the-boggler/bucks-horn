# Song of Eratosthenes

An interactive score for exploring prime numbers, their gaps, and how smaller primes mark the number line. By William Reed Buckley Mower.

[Play the Song of Eratosthenes](https://the-boggler.github.io/bucks-horn/)

This is a static site. Open `index.html` to try it locally.

## Drop the Needle

[Play the certified 100-digit passage](https://the-boggler.github.io/bucks-horn/needle.html?start=10%5E99&width=2048). The four chimes sit at offsets 289, 303, 711, and 1287 from 10^99, so the verified gaps are 14, 408, and 576. The browser rules out every nonprime in this passage; the [PARI/GP ECPP certificates](needle-certificates.txt) prove that the remaining four are prime.

Below 2^64, the browser uses [seven deterministic Miller–Rabin bases](https://ceur-ws.org/Vol-1326/020-Forisek.pdf). For larger numbers strictly below 318665857834031151167461, it uses the [first twelve prime bases, proved sufficient in this range](https://doi.org/10.1090/mcom/3134). At or above that bound, outside the certified passage, playback pauses at the first unproved candidate and plays one ocean wave instead of a prime chime. Proven composites do not stop playback, even if their chords are incomplete. Composite chords use known prime factors up to 97, beginning at each prime's square, just as in the original flute. Higher voices are not implied absent.

Run the arithmetic regression checks with node test/needle.test.cjs. For local playback, serve this folder with any static HTTP server.

## Prime Hunt
Open `hunt.html` on a static HTTP server. The game uses the Drop the Needle arithmetic, the factual GIMPS exponent list and the published maximal-gap endpoints. PrimePages is linked for separate lookup, not counted as an automatic match. First logged in the registry does not mean first discovered. The ready-to-configure Firebase service is under `registry/`; local browser storage is the default.

The deployed registry uses Firebase email-link sign-in for claims. Guests may browse. The ledger displays a chosen finder name, prime and timestamp. It shows a verified email only for the individual claim where the finder opted in; the finder can hide it by signing in again and entering the claimed prime. Firebase Authentication keeps the sign-in email separate from public claim data. Claiming here does not request a payout or submit a result to GIMPS.

The shared Prime Atlas stores consecutive server-sieved stretches from 2, up to a version-one ceiling of 1,000,000,000. The frontier and page are saved in the same transaction. A stale or duplicated contribution cannot skip a stretch. The atlas is separate from the out-of-order finder ledger even though both are on the same page.

Small verified claims are inline. The archive routes digit strings over 4,096 digits to private Cloud Storage and keeps formula, source, size and checksum in Firestore. The game's ordinary proof limit is unchanged: visitors cannot upload large digit files or mark them as proven. The verified known record M136279841 uses this path; its 41 MB text can be retrieved by an authorized project operator, while the game provides a local text export for patches and the exact recipe for the record.

For a probable prime of at most 120 digits, Prime Hunt can try a bounded Pocklington proof in a browser worker. It factors enough of n−1 when practical, proves those factors, and checks modular witnesses. A failed attempt leaves the number unproved, never composite by default. A claim submits the compact certificate for independent server recomputation; only then is the proven claim eligible for shared storage. Certificates can be exported and rechecked locally. GIMPS uses separate official work assignments and reporting, not the public ledger.
