# Cleanova: fixes in this pass and open security items

## Fixed

### Bills (www/tools10.js, tools12.js, tools3.js, tools2.js, WebPlugin.java)
- Bills from the first bills tool (LESCO/IESCO/SNGPL…, rent, instalments, fees) were moved into a hidden
  `legacy` list on upgrade and never shown. They are now brought back as normal bills (an "Other" type
  for rent, fees and similar), with their paid history kept.
- The first tool's monthly notifications (random ids) were never cancelled, so they kept firing forever.
  They are cancelled during the upgrade.
- All PITC companies (LESCO, IESCO, FESCO, MEPCO, GEPCO, PESCO, HESCO, SEPCO, QESCO, TESCO) plus SNGPL and PTCL
  are supported. "View bill" opens each company's bill lookup page, not its home page.
- Auto-fill of the consumer number: on SSGC it went into the site's search box, and on PITC it skipped
  the real box (named `searchTextBox`) so nothing was filled. It now picks the box labelled for a reference
  or consumer number, skips search, captcha, login and phone boxes, respects `maxlength`, and only fills
  pages on the company's own site.
- An empty "reminder day" field was saved as day 1. It now follows the due date.
- Two bills from the same company (for example two KE meters) overwrote each other's history. History is
  now kept per bill.
- A paid bill stayed "paid" forever. When the next month's bill is due, it comes back as due, with an
  estimated date and the last amount shown.
- Notification ids overlapped after 10 bills. Each bill now has its own id range.
- Malformed dates showed "NaN days". Amounts with commas (10,241) and dd/mm/yyyy dates in "Paste all numbers"
  were not read.
- Links typed by the user must be http(s). A `javascript:` link is refused.
- Rendering no longer crashes on an unknown company code.
- The old duplicate bills implementation in tools3.js was removed (it was overridden at load time but
  wrote the same storage key in the old format). Its electricity estimate moved to the bills screen.
- tests/smoke.js now checks that old bills data survives the upgrade.

### Self-update (SensePlugin.java, tools9.js, tools10.js, build-apk.yml)
- Updates download over HTTPS only, and a redirect cannot drop to http.
- CI now writes the SHA-256 of `www.zip` into the release body and `latest.json`, and the app rejects a
  bundle that does not match. This protects the jsDelivr and raw mirrors. Older releases that have no
  checksum still work.
- The web bundle the app is running from is no longer deleted while the new one downloads (lazy files
  such as QR libraries went missing until a restart).
- File and zip streams are closed when an error happens, and a partly extracted folder is removed.

### Firestore rules (family/firestore.rules): deploy with `firebase deploy --only firestore:rules`

Published to project cleanova-5f6f5 on 9 Dec 2026 (Firebase/Cloud console); the live rules were checked to match this file.
- Any signed-in user who knew a circle code could post SOS, zone or battery events into that family. Only
  approved members and the admin can do this now.
- A chat member could edit their own message to show someone else's `uid`. The author can no longer be changed.
- Track points can only be written under a member document that exists.

## Open: needs your decision

1. **Signing key: rotated (9 Dec 2026).** `smaa.keystore` (public password `android`) was removed from the
   project. Both workflows now sign only with the release key from repository secrets, and fail with a
   clear error when the secrets are missing. The new key (`cleanova-release.jks`, alias `cleanova`,
   SHA-256 fingerprint `9B:3C:2E:02:...:FD:70`) and `SECRETS-README.txt` are kept outside the repository, in Documents\Cleanova-signing.
   Steps that must be done by hand:
   - Add the four `SIGNING_*` secrets in GitHub > Settings > Secrets and variables > Actions.
   - Delete `smaa.keystore` from the repository and from its git history (for example with `git filter-repo --path smaa.keystore --invert-paths`).
   - Tell users to uninstall the old app once and install the new APK. Android refuses an update signed
     with a different key.
2. The OTA checksum comes from the same GitHub repository as the bundle. Full protection against a
   compromised repository needs a signature checked against a public key built into the APK.
3. The manifest asks for many sensitive permissions (`QUERY_ALL_PACKAGES`, `MANAGE_EXTERNAL_STORAGE`,
   `READ_CONTACTS`, `ACCESS_BACKGROUND_LOCATION`, `REQUEST_INSTALL_PACKAGES`…). This matters for a Play
   Store listing, where each one needs a declared reason.
