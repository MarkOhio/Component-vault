// DRAFT legal text. REQUIRES HUMAN REVIEW before launch. Items in [BRACKETS] are placeholders for facts
// only the operator can supply. Nothing here is legal advice.

export const TERMS_VERSION = '2026-12-draft-1';
export const OPERATOR = '[OPERATOR NAME]';
export const CONTACT = '[CONTACT EMAIL]';

export const termsHtml = `
<p class="draftflag">DRAFT: REQUIRES HUMAN REVIEW</p>
<h2>Terms of Use</h2>
<p class="muted small">Version ${TERMS_VERSION}</p>

<h3>1. The service</h3>
<p>Component Vault ("the service") lets you save, preview, organise and share web components and code. It is operated by ${OPERATOR} ("we", "us"). It is free to use.</p>

<h3>2. Your account</h3>
<p>You sign in with an email and password, or with Google if offered. You are responsible for keeping your sign-in details secret and for what happens under your account. Give us accurate information.</p>

<h3>3. Your content</h3>
<p>You keep ownership of everything you save. You allow us to store, process and display it only as needed to run the service for you, including showing it to people you choose to share a link with. You confirm you have the right to save and share what you upload, and that it does not infringe anyone's rights or contain malware.</p>

<h3>4. Share links</h3>
<p>A share link is public: anyone who has it can open what you shared until it expires or you revoke it. You decide whether viewers can see the code, copy the code, and use the sample-website preview. These are interface settings only. The component runs in the viewer's browser, so a determined person can always inspect what runs there. Only share code you are comfortable exposing. You are responsible for what you share.</p>

<h3>5. Acceptable use</h3>
<p>Do not use the service to break the law, attack or probe systems, distribute malware, harvest data, overload the service, or store or share content that infringes others' rights or is abusive or harmful. We may remove content, disable links or suspend accounts that break these rules.</p>

<h3>6. No guarantee</h3>
<p>The service is provided "as is", without promises of uninterrupted availability or that nothing will be lost. Keep your own backups using the export tools in Settings. To the extent the law allows, we are not liable for loss arising from using the service. [LEGAL REVIEW: liability wording and consumer-law carve-outs].</p>

<h3>7. Deleting your account</h3>
<p>You can delete your account in Settings. We then delete your components, collections, share links, preferences and sign-in account from our database. We keep a minimal record that an account existed: <b>your email address, the date the account was created and the date it was deleted</b>. We keep it for [PURPOSE, for example legal obligations and record-keeping] for [RETENTION PERIOD: TO BE DECIDED]. We may disclose it where the law requires, for example to an authority acting lawfully.</p>

<h3>8. Changes and ending</h3>
<p>We may change these terms or the service. If the terms change materially we will ask you to accept them again. You may stop using the service at any time. We may suspend or end access for serious or repeated breaches.</p>

<h3>9. Law and contact</h3>
<p>These terms are governed by the laws of [JURISDICTION]. Contact: ${CONTACT}.</p>
`;

export const privacyHtml = `
<p class="draftflag">DRAFT: REQUIRES HUMAN REVIEW</p>
<h2>Privacy Policy</h2>
<p class="muted small">Version ${TERMS_VERSION}</p>

<h3>Who we are</h3>
<p>${OPERATOR}, [ADDRESS]. Contact: ${CONTACT}.</p>

<h3>What we collect</h3>
<ul>
  <li><b>Account details:</b> your email address and display name. If you sign in with Google, the profile name and photo Google provides. Your password is handled by Google Firebase Authentication. We never see it or store it ourselves.</li>
  <li><b>What you save:</b> components (code, notes, categories, favourites), collections, cover images, preferences, and the share links you create.</li>
  <li><b>Records of your choices:</b> which version of these terms you accepted and when.</li>
</ul>
<p>We do not run analytics, advertising or tracking, and we do not sell or rent your data.</p>

<h3>Why we use it</h3>
<p>To provide your account and library, sync it between your devices, and create share links you ask for. Legal basis: providing the service you asked for, and your agreement to the terms [CONFIRM LEGAL BASIS UNDER THE NIGERIA DATA PROTECTION ACT 2023 AND ANY OTHER APPLICABLE LAW].</p>

<h3>Where it is stored and who can see it</h3>
<p>Your data is stored with Google (Firebase Authentication and Cloud Firestore) [CONFIRM REGION AND INTERNATIONAL TRANSFER SAFEGUARDS]. Google encrypts it in transit and at rest. Access from the app is limited to your own account by security rules, except items you deliberately share by link. Your content is not hashed or end-to-end encrypted: the service operator has technical administrator access to the database. [CONFIRM OPERATOR ACCESS POLICY AND STATE IT HERE, for example that content is not reviewed except to investigate abuse or comply with the law.]</p>

<h3>Cookies and browser storage</h3>
<p>We do not set cookies and we use no tracking technologies. The service stores the following in your browser because it cannot work without it: your sign-in session (Firebase), an offline copy of your library (IndexedDB), your preferences such as theme and default device (local storage), and your record of accepting these terms. Clearing your browser data removes these. We use no analytics or advertising, so no consent banner for them is needed. If that changes, we will ask first.</p>

<h3>How long we keep it</h3>
<p>Until you delete it or delete your account. After account deletion we keep only your email address and the account creation and deletion dates, for [PURPOSE] for [RETENTION PERIOD: TO BE DECIDED], and may disclose them where the law requires.</p>

<h3>Your rights</h3>
<p>You can export everything (Settings, Your data), correct anything by editing it, delete your content or your whole account (Settings), and complain to the Nigeria Data Protection Commission or your local regulator. Contact ${CONTACT} for other requests.</p>

<h3>Children</h3>
<p>The service is not intended for people under [MINIMUM AGE: TO BE DECIDED].</p>

<h3>Changes</h3>
<p>If this policy changes materially we will tell you and ask you to accept again.</p>
`;
