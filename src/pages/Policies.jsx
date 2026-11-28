import { useEffect } from 'react';
import { Link } from '../lib/router.jsx';
import { F } from '../assets/index.js';
import '../styles/policies.css';

/** Shown on every policy. Change here when a policy is revised. */
const UPDATED = '27 November 2026';
/** Public contact for privacy, support and complaints. */
const CONTACT = 'getrydoapp@gmail.com';
const Mail = ({ subject }) => <a href={`mailto:${CONTACT}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}>{CONTACT}</a>;

const docs = {
  privacy: { title: 'Privacy Policy', description: 'What information RYDO collects, why we use it, who we share it with and the choices you have.' },
  terms: { title: 'Terms of Service', description: 'The rules for using the RYDO app to book rides and deliveries.' },
  'payments-and-refunds': { title: 'Payments, Cancellations and Refunds', description: 'How fares, the RYDO Wallet, cancellations and refunds work.' },
  'driver-courier-partner': { title: 'Driver and Courier Terms', description: 'The terms for drivers and couriers who earn with RYDO.' },
  safety: { title: 'Safety and Community Guidelines', description: 'The safety tools in RYDO and the behaviour we expect from everyone.' },
  business: { title: 'Business Accounts', description: 'How RYDO business accounts, members and the business wallet work.' },
  accessibility: { title: 'Accessibility', description: 'Our commitment to making RYDO usable for everyone, and how to tell us when it isn’t.' },
  'waitlist-privacy': { title: 'Waitlist Privacy Notice', description: 'How we handle the details you give us when you join the RYDO waitlist.' },
  'waitlist-terms': { title: 'Waitlist Terms', description: 'The terms for using this website and joining the RYDO waitlist.' },
};

export default function Policies({ path }) {
  const slug = path.split('/')[2];
  const doc = docs[slug];
  useEffect(() => {
    const title = doc ? `${doc.title} | RYDO` : 'Policies | RYDO';
    document.title = title;
    let description = document.querySelector('meta[name="description"]');
    if (!description) { description = document.createElement('meta'); description.name = 'description'; document.head.append(description); }
    description.content = doc?.description ?? 'RYDO’s privacy policy, terms of service and other policies.';
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) { canonical = document.createElement('link'); canonical.rel = 'canonical'; document.head.append(canonical); }
    canonical.href = `https://getrydo.app${path}`;
    const metas = [['og:title', title], ['og:description', description.content], ['og:url', canonical.href]];
    const old = metas.map(([property]) => [property, document.querySelector(`meta[property="${property}"]`)?.content]);
    metas.forEach(([property, content]) => { let meta = document.querySelector(`meta[property="${property}"]`); if (!meta) { meta = document.createElement('meta'); meta.setAttribute('property', property); document.head.append(meta); } meta.content = content; });
    return () => {
      document.title = 'RYDO | Move on your terms'; canonical.href = 'https://getrydo.app/';
      old.forEach(([property, content]) => { const meta = document.querySelector(`meta[property="${property}"]`); if (meta && content) meta.content = content; });
    };
  }, [path, doc]);

  const inApp = openedFromApp();
  return <main className="policy-page">
    <header className="policy-header">{inApp
      ? <span className="policy-brand"><img src={F.logoDark} alt="RYDO" /></span>
      : <><Link to="/" className="policy-brand" aria-label="RYDO home"><img src={F.logoDark} alt="RYDO" /></Link><Link to="/" className="policy-home">Back to website</Link></>}</header>
    <div className="policy-layout">
      <aside className="policy-rail"><p className="policy-eyebrow">RYDO · POLICIES</p><h2>Policies</h2><nav aria-label="Policy documents">
        <Link aria-current={!doc ? 'page' : undefined} to="/policies">Overview</Link>
        {Object.entries(docs).map(([key, value]) => <Link key={key} aria-current={slug === key ? 'page' : undefined} to={`/policies/${key}`}>{value.title}</Link>)}
      </nav><p className="policy-scope">Questions about any of these policies? Email <Mail /> or use Help and Support in the app.</p></aside>
      <article className="policy-content">
        {!doc ? <>
          <p className="policy-eyebrow">POLICIES</p><h1>Policies and notices</h1>
          <p className="policy-lead">How RYDO works, how we look after your information and what we expect from everyone who uses RYDO. We’ve written them to be read, not skimmed past.</p>
          <div className="policy-cards">{Object.entries(docs).map(([key, value], index) => <Link key={key} to={`/policies/${key}`}><span>{String(index + 1).padStart(2, '0')} · {key.startsWith('waitlist') ? 'WAITLIST' : 'RYDO APP'}</span><h2>{value.title}</h2><p>{value.description}</p><b>Read →</b></Link>)}</div>
          <p className="policy-small">Last updated {UPDATED}.</p>
        </> : <Document slug={slug} />}
      </article>
    </div>
    <footer className="policy-footer">RYDO · Move on your terms <span>Policies for the RYDO app and website</span></footer>
  </main>;
}

function DocHead({ eyebrow, title, intro }) {
  return <><p className="policy-eyebrow">{eyebrow}</p><h1>{title}</h1><p className="policy-lead">{intro}</p><p className="policy-small">Last updated {UPDATED}</p></>;
}

function Toc({ items }) {
  return <nav className="policy-toc" aria-label="On this page"><b>On this page</b>{items.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>;
}

function Document({ slug }) {
  const pages = {
    privacy: <Privacy />, terms: <Terms />, 'payments-and-refunds': <Payments />,
    'driver-courier-partner': <PartnerTerms />, safety: <Safety />, business: <Business />,
    accessibility: <Accessibility />,
    'waitlist-privacy': <WaitlistPrivacy />, 'waitlist-terms': <WaitlistTerms />,
  };
  return pages[slug] ?? <><h1>Page not found</h1><p>We couldn’t find that policy.</p><Link to="/policies">See all policies</Link></>;
}

function Privacy() { return <>
  <DocHead eyebrow="01 · PRIVACY" title="Privacy Policy" intro="This policy explains what personal information RYDO collects when you use our app to book rides and deliveries or to drive and deliver with us, why we use it, who we share it with and the rights you have under the Nigeria Data Protection Act 2023." />
  <Toc items={[['collect', 'What we collect'], ['use', 'How we use it'], ['bases', 'Legal bases'], ['share', 'Who we share it with'], ['transfers', 'International transfers'], ['retention', 'How long we keep it'], ['security', 'Security'], ['rights', 'Your rights'], ['closure', 'Deleting your account'], ['children', 'Children'], ['contact', 'Contact us']]} />
  <section id="collect"><h2>What we collect</h2>
    <p><b>Account details.</b> Your name, phone number, email address, date of birth, profile photo, account type (customer, driver or courier) and the settings you choose. If you add a passkey or turn on two-step verification, we keep what we need to check it’s you.</p>
    <p><b>Trips and deliveries.</b> Pickup and destination, saved places such as Home and Work, scheduled times, the service you chose, fares, promotions, ratings, and for deliveries the parcel and recipient details, delivery PIN checks and proof-of-delivery photos.</p>
    <p><b>Location.</b> With your permission, your device’s location while you use the app, to set your pickup and show your trip. You can turn location off and type a pickup instead. For drivers and couriers, location is used while online and during a job so we can send nearby requests and show progress to the customer. The app does not ask for location in the background.</p>
    <p><b>Payments.</b> Your RYDO Wallet balance and transactions, payment method choices and receipts. Card and bank payments are handled by our payment provider; we don’t receive or store your full card number.</p>
    <p><b>Driver and courier applications.</b> Identity details, a selfie, driver’s licence, vehicle details and photos, insurance documents, emergency contact and the bank account you want to be paid into.</p>
    <p><b>Safety and support.</b> Messages with support, incident reports, SOS alerts, trusted contacts, shared-trip links, and in-app call and chat records connected to a trip.</p>
    <p><b>Device and usage.</b> App version, device type, operating system, notification tokens, sign-in history and how features are used, so we can keep accounts secure and fix problems. When you use an invite code or promotion, we may record a device identifier to stop the same offer being claimed repeatedly.</p>
  </section>
  <section id="use"><h2>How we use your information</h2>
    <ul>
      <li>To create your account, verify your phone number and email, and keep you signed in securely.</li>
      <li>To show prices, match you with a nearby driver or courier, and run your trip or delivery from pickup to drop-off.</li>
      <li>To take payments, manage the RYDO Wallet, issue receipts and pay drivers and couriers.</li>
      <li>To review driver and courier applications and keep documents up to date.</li>
      <li>To provide safety features, investigate reports and respond to emergencies.</li>
      <li>To answer support requests and resolve complaints and disputes.</li>
      <li>To prevent fraud, misuse of promotions and unauthorised access.</li>
      <li>To send trip updates and service messages, and, if you allow it, news and offers. You can switch offers off at any time in Settings.</li>
      <li>To meet our legal, tax and accounting obligations.</li>
    </ul>
    <p><b>Automated decisions.</b> Fare estimates, matching and some fraud checks are automated. If an automated check affects you, for example an invite reward held for review, you can ask a person on our team to look at it again.</p>
  </section>
  <section id="bases"><h2>Our legal bases</h2>
    <p>We use your information because it is <b>necessary to provide the service you asked for</b> (your account, trips, deliveries and payments); because we have a <b>legal obligation</b> (for example, keeping financial records); because we have a <b>legitimate interest</b> in keeping RYDO safe, secure and free from fraud, balanced against your rights; or because you have given <b>consent</b> (for example, location access and marketing messages). Where we rely on consent, you can withdraw it at any time.</p>
  </section>
  <section id="share"><h2>Who we share it with</h2>
    <p><b>The other person on your trip.</b> Customers see their driver or courier’s first name, photo, vehicle and live location. Drivers and couriers see the customer’s first name, pickup and destination, and for deliveries the recipient’s name and phone number. Phone calls in the app are connected without showing either person’s number.</p>
    <p><b>Service providers</b> who work for us under contract: Amazon Web Services (hosting), Korapay (card and bank payments), Termii (SMS codes), Brevo (email), Google Maps and OpenStreetMap (maps and addresses), Apple and Google (push notifications), and Cloudflare and Netlify (website hosting). They may only use your information to provide their service to us.</p>
    <p><b>People you choose.</b> Trusted contacts and anyone you send a shared-trip link to.</p>
    <p><b>Authorities</b>, when the law requires it, or to protect someone’s safety in an emergency.</p>
    <p>We do not sell your personal information.</p>
  </section>
  <section id="transfers"><h2>International transfers</h2>
    <p>Some of our providers store or process information outside Nigeria, including in the European Union. When that happens we use providers that offer adequate protection, with contractual safeguards, as the Nigeria Data Protection Act requires.</p>
  </section>
  <section id="retention"><h2>How long we keep it</h2>
    <p>We keep information only for as long as we need it for the purposes above. Account details are kept while your account is open. Trip, payment and wallet records are kept for as long as tax, accounting and dispute rules require. Safety reports may be kept longer where needed to protect people. When information is no longer needed, we delete it or anonymise it so it can’t identify you.</p>
  </section>
  <section id="security"><h2>Security</h2>
    <p>We protect your information with encryption in transit, access controls that limit staff to what their role needs, audit logs of staff actions, secure sign-in options such as passkeys and two-step verification, and the ability to sign out other devices. No system is completely secure, so please keep your phone and sign-in codes private and tell us straight away if you think your account has been accessed by someone else.</p>
  </section>
  <section id="rights"><h2>Your rights</h2>
    <p>Under the Nigeria Data Protection Act you can ask to:</p>
    <ul>
      <li>see the personal information we hold about you and get a copy;</li>
      <li>correct information that is wrong or incomplete;</li>
      <li>delete your information, or restrict how we use it;</li>
      <li>object to us using it, including for marketing;</li>
      <li>move your information to another service; and</li>
      <li>have a person review an automated decision that affects you.</li>
    </ul>
    <p>Many of these you can do yourself in the app: edit your profile, change notification settings, download your data or delete your account. For anything else, contact us using the details below. We may need to confirm your identity first, and we will respond within the time the law requires. If you’re not satisfied with our answer, you can complain to the Nigeria Data Protection Commission (ndpc.gov.ng).</p>
  </section>
  <section id="closure"><h2>Deleting your account</h2>
    <p>You can delete your account from Settings in the app. Any active trip or delivery must be finished or cancelled first. You then have 30 days to change your mind by signing back in. After that, your account is closed, your sessions are ended and your profile details are removed or anonymised. We keep only what we must, such as payment records required by law, or information connected to an open dispute or safety report.</p>
  </section>
  <section id="children"><h2>Children</h2>
    <p>RYDO accounts are for people aged 18 and over. We don’t knowingly collect information from children. If you think a child has created an account, please contact us and we will remove it.</p>
  </section>
  <section id="contact"><h2>Changes and contact</h2>
    <p>If we make important changes to this policy, we will tell you in the app or by email before they take effect. For privacy questions or requests, email <Mail subject="Privacy request" /> or use Help and Support in the app.</p>
  </section>
</>; }

function Terms() { return <>
  <DocHead eyebrow="02 · TERMS" title="Terms of Service" intro="These terms apply when you use the RYDO app to book rides and deliveries. By creating an account, you agree to them. Please read them together with our Privacy Policy and our Payments, Cancellations and Refunds policy." />
  <Toc items={[['service', 'The service'], ['accounts', 'Your account'], ['bookings', 'Booking'], ['conduct', 'Using RYDO responsibly'], ['deliveries', 'Deliveries'], ['availability', 'Availability'], ['liability', 'Our responsibility to you'], ['content', 'Content and our brand'], ['suspension', 'Suspension and closure'], ['changes', 'Changes and disputes']]} />
  <section id="service"><h2>The service</h2>
    <p>RYDO is an app that connects people who need a ride or a delivery with independent drivers and couriers nearby. You can book now or schedule ahead, see the price before you confirm, follow your trip live and pay with cash, your RYDO Wallet or online.</p>
  </section>
  <section id="accounts"><h2>Your account</h2>
    <p>You must be at least 18 to create an account. Give us accurate details and keep them up to date. Your account is personal to you: don’t share it, and keep your phone, passkeys and sign-in codes safe. You are responsible for activity on your account. Tell us straight away if you think someone else has used it.</p>
  </section>
  <section id="bookings"><h2>Booking a ride or delivery</h2>
    <p>Before you confirm, the app shows the service, pickup, destination and price. A booking is confirmed only when a driver or courier accepts it. The price may change if you change the destination, add stops or make the driver wait beyond the free waiting time; the app will show you the new amount. Scheduled bookings are paid in advance.</p>
    <p>Promotions are subject to the conditions shown with them, and only one promotion can be used on each booking. Payments, cancellations and refunds are covered in our <Link to="/policies/payments-and-refunds">Payments, Cancellations and Refunds</Link> policy.</p>
  </section>
  <section id="conduct"><h2>Using RYDO responsibly</h2>
    <p>Treat drivers, couriers and other users with respect. Don’t harass, threaten or discriminate against anyone, damage a vehicle, give false details, misuse safety features, or use RYDO for anything illegal. Wear a seatbelt and follow the driver’s reasonable safety instructions. See our <Link to="/policies/safety">Safety and Community Guidelines</Link>.</p>
  </section>
  <section id="deliveries"><h2>Deliveries</h2>
    <p>Describe your parcel honestly and pack it properly. Don’t send anything illegal, dangerous or prohibited, including weapons, drugs, explosives, flammable items, live animals, cash or valuables you can’t afford to lose. Make sure the recipient’s details are correct and that they can receive the parcel. The courier may refuse a parcel that looks unsafe or doesn’t match its description.</p>
  </section>
  <section id="availability"><h2>Availability</h2>
    <p>RYDO is available in the cities shown in the app. We work hard to find you a driver or courier quickly, but we can’t guarantee one will always be available, or exact arrival times, as traffic and conditions vary. We may change or improve features over time.</p>
  </section>
  <section id="liability"><h2>Our responsibility to you</h2>
    <p>We will provide the app with reasonable care and skill. If something goes wrong with a trip or delivery, contact us through Help and Support and we will look into it and put things right where we are responsible. Nothing in these terms removes rights you have under Nigerian consumer protection law, including the Federal Competition and Consumer Protection Act. To the extent the law allows, we are not responsible for losses that we could not reasonably have foreseen or that were caused by events outside our control.</p>
  </section>
  <section id="content"><h2>Content and our brand</h2>
    <p>The RYDO app, name, logo and designs belong to RYDO. You may use the app for your own personal use only. You keep ownership of anything you submit, such as ratings, photos or messages, and you allow us to use it as needed to run the service and keep people safe.</p>
  </section>
  <section id="suspension"><h2>Suspension and closure</h2>
    <p>We may limit or suspend an account if we reasonably believe it is needed for safety, to prevent fraud, or because these terms or the law have been broken. Where it is safe and lawful to do so, we will tell you why and how to ask us to review the decision. You can close your account at any time in Settings.</p>
  </section>
  <section id="changes"><h2>Changes and disputes</h2>
    <p>We may update these terms. If a change is important, we will tell you in the app before it takes effect. If you have a complaint, contact us first at <Mail subject="Complaint" /> or through Help and Support and we will try to resolve it. These terms are governed by the laws of the Federal Republic of Nigeria, and you can still contact the Federal Competition and Consumer Protection Commission or the courts.</p>
  </section>
</>; }

function Payments() { return <>
  <DocHead eyebrow="03 · PAYMENTS" title="Payments, Cancellations and Refunds" intro="How paying for RYDO works, what happens when plans change and how refunds are made." />
  <Toc items={[['prices', 'Prices'], ['methods', 'Ways to pay'], ['wallet', 'RYDO Wallet'], ['cancel', 'Cancellations'], ['refunds', 'Refunds'], ['problems', 'Payment problems']]} />
  <section id="prices"><h2>Prices</h2>
    <p>You see the price before you confirm. It includes any VAT and fees that apply, which are shown on your receipt. The price can change if you change the destination, add a stop, or keep the driver waiting beyond the free waiting time. A card processing fee may apply to card payments and wallet top-ups; if it does, it is shown before you pay.</p>
  </section>
  <section id="methods"><h2>Ways to pay</h2>
    <ul>
      <li><b>Cash:</b> pay the driver or courier at the end of the trip, or at pickup for deliveries. Not available for scheduled bookings.</li>
      <li><b>RYDO Wallet:</b> pay from your wallet balance.</li>
      <li><b>Pay online:</b> pay by card or bank transfer through our payment provider, Korapay. We don’t store your card details.</li>
    </ul>
    <p>Scheduled rides are paid in advance by card or from your wallet. Scheduled deliveries are paid in advance from your wallet. Every payment gets a receipt in the app.</p>
  </section>
  <section id="wallet"><h2>RYDO Wallet</h2>
    <p>You can top up your wallet by card or bank transfer and use the balance for rides and deliveries. Refunds and ride credit are added to your wallet. Your wallet balance is not a bank account and does not earn interest.</p>
  </section>
  <section id="cancel"><h2>Cancellations</h2>
    <ul>
      <li>You can cancel a ride for free before the trip starts.</li>
      <li>If you cancel a prepaid scheduled ride, the full amount goes back to your wallet.</li>
      <li>If we can’t find a driver for a scheduled ride by 30 minutes before pickup, we cancel it and the full amount goes back to your wallet.</li>
      <li>You can cancel a delivery before the parcel is collected. Once collected, the parcel will either be delivered or returned to you. A return fare applies only if you agreed to it before dispatch.</li>
    </ul>
  </section>
  <section id="refunds"><h2>Refunds</h2>
    <p>If you were charged incorrectly, charged twice, or a trip didn’t happen as it should have, tell us through Help and Support with the trip or transaction reference. When a refund is approved, it is added to your RYDO Wallet and you will get a notification. If a wallet credit isn’t suitable for you, or the law gives you the right to a refund to your original payment method, tell us and we will arrange it.</p>
  </section>
  <section id="problems"><h2>Payment problems</h2>
    <p>If a payment fails, is pending or looks wrong, contact Help and Support or email <Mail subject="Payment problem" /> with the reference, date and amount. Never share your card PIN, password or one-time codes with anyone, including RYDO staff. If the problem is with your bank or card, you can also contact your bank.</p>
  </section>
</>; }

function PartnerTerms() { return <>
  <DocHead eyebrow="04 · DRIVERS AND COURIERS" title="Driver and Courier Terms" intro="These terms apply if you drive or deliver with RYDO. They apply alongside our Terms of Service, Privacy Policy and Safety and Community Guidelines." />
  <Toc items={[['relationship', 'Our relationship'], ['apply', 'Applying'], ['work', 'Taking jobs'], ['plans', 'Access plans'], ['earnings', 'Earnings and withdrawals'], ['standards', 'Standards'], ['status', 'Account review']]} />
  <section id="relationship"><h2>Our relationship</h2>
    <p>Drivers and couriers are independent. You decide when to go online and which requests to accept. RYDO provides the app that connects you with customers; it does not employ you or guarantee a minimum number of jobs or income. You are responsible for your own taxes, licences, insurance and vehicle costs.</p>
  </section>
  <section id="apply"><h2>Applying</h2>
    <p>To apply, you’ll give us your identity details, a selfie, your driver’s licence, vehicle details and photos, insurance, an emergency contact and the bank account you want to be paid into. Your documents must be genuine, valid and in your name. We review every application and will tell you if it’s approved, declined or needs more information. Keep your documents up to date; your account may be paused if a document expires.</p>
  </section>
  <section id="work"><h2>Taking jobs</h2>
    <p>When you’re online, the app sends you nearby requests with the pickup, destination and fare. You can accept or decline. Once you accept, complete the job as shown in the app, use the in-app navigation and calls, and follow the pickup and delivery steps, including the delivery PIN. Couriers must keep parcels safe, must not open them, and may refuse a parcel that looks unsafe or prohibited.</p>
  </section>
  <section id="plans"><h2>Access plans</h2>
    <p>To go online, you need an active access plan. The app shows each plan’s price and length before you buy. You keep your fares; RYDO does not take a commission from them. Auto-renew is off unless you turn it on, and you can switch it off at any time; when it’s on, the plan renews from your RYDO Wallet.</p>
  </section>
  <section id="earnings"><h2>Earnings and withdrawals</h2>
    <p>Fares from wallet and online payments are added to your RYDO Wallet; cash fares are paid to you directly by the customer. You can withdraw to a bank account in your own name, protected by your withdrawal PIN. The minimum amount and any fee are shown before you confirm. For your security, withdrawals are paused for 24 hours after you change your phone number. If a withdrawal fails, the amount and fee go back to your wallet.</p>
  </section>
  <section id="standards"><h2>Standards</h2>
    <p>Drive safely and legally, keep your vehicle clean and roadworthy, treat customers with respect, and never ask for more than the fare shown in the app. Don’t let anyone else use your account or vehicle for RYDO jobs.</p>
  </section>
  <section id="status"><h2>Account review</h2>
    <p>We may pause or end access to RYDO for expired documents, safety concerns, fraud, low ratings caused by serious or repeated issues, or breaking these terms. Except when we must act immediately to keep people safe, we will tell you the reason and give you a chance to respond. You can ask us to review any decision through Help and Support or at <Mail subject="Account review" />.</p>
  </section>
</>; }

function Safety() { return <>
  <DocHead eyebrow="05 · SAFETY" title="Safety and Community Guidelines" intro="Everyone deserves to feel safe on every trip. These are the tools RYDO gives you and the standards we expect from customers, drivers and couriers." />
  <Toc items={[['tools', 'Safety tools'], ['sos', 'In an emergency'], ['report', 'Reporting a problem'], ['conduct', 'Community standards']]} />
  <section id="tools"><h2>Safety tools</h2>
    <ul>
      <li><b>Check your driver:</b> before you get in, check that the name, photo, car and plate number match what the app shows.</li>
      <li><b>Share your trip:</b> send a live trip link to anyone you trust. You can stop sharing at any time.</li>
      <li><b>Trusted contacts:</b> add people who can be alerted if you use SOS.</li>
      <li><b>Private calls and chat:</b> contact your driver or courier through the app without sharing your phone number.</li>
      <li><b>Ratings:</b> rate every trip so we can keep standards high.</li>
    </ul>
  </section>
  <section id="sos"><h2>In an emergency</h2>
    <p>If you are in immediate danger, call the emergency services on <b>112</b> first. The SOS button in the app alerts the RYDO safety team with your trip details and location, and notifies your trusted contacts. SOS is not a replacement for the police, ambulance or fire services.</p>
  </section>
  <section id="report"><h2>Reporting a problem</h2>
    <p>You can report an incident from the trip in the app or through Help and Support, even after the trip has ended. Our safety team reviews every report, may contact everyone involved, and may suspend accounts while we investigate. We keep reports confidential and only share them where needed to keep people safe or when the law requires it.</p>
  </section>
  <section id="conduct"><h2>Community standards</h2>
    <ul>
      <li>Be respectful. No harassment, threats, violence, sexual misconduct or discrimination of any kind.</li>
      <li>Keep it legal. No illegal goods, weapons or drugs, and no use of RYDO to commit a crime.</li>
      <li>Be honest. Give accurate details and never misuse SOS or reports.</li>
      <li>Respect property. Don’t damage vehicles or parcels.</li>
      <li>Stay safe. Wear a seatbelt, follow traffic laws and don’t drive under the influence.</li>
    </ul>
    <p>Breaking these standards can lead to losing access to RYDO.</p>
  </section>
</>; }

function Business() { return <>
  <DocHead eyebrow="06 · BUSINESS" title="Business Accounts" intro="RYDO business accounts let companies pay for their team’s rides and deliveries from one place. This page explains how they work." />
  <Toc items={[['how', 'How it works'], ['managers', 'Managers’ responsibilities'], ['data', 'Your team’s information'], ['billing', 'Billing and statements']]} />
  <section id="how"><h2>How it works</h2>
    <p>Any RYDO user can create a business account and becomes its manager. Managers can invite team members by phone number, give them a role, set an optional monthly spending limit and fund a business wallet that members can use for eligible trips.</p>
  </section>
  <section id="managers"><h2>Managers’ responsibilities</h2>
    <p>Only invite people who are allowed to use the account, keep spending limits up to date, and remove members promptly when they leave your organisation. The business is responsible for trips its members charge to the business wallet.</p>
  </section>
  <section id="data"><h2>Your team’s information</h2>
    <p>Managers can see members’ names, phone numbers and roles, and the trips and charges made with the business wallet. Each member’s personal information is otherwise handled under our <Link to="/policies/privacy">Privacy Policy</Link>. If your business needs a data processing agreement, contact us at <Mail subject="Business data processing agreement" />.</p>
  </section>
  <section id="billing"><h2>Billing and statements</h2>
    <p>Business wallet payments get receipts like any other trip, and managers can download monthly statements. You can add your company’s VAT number to the business account.</p>
  </section>
</>; }

function WaitlistPrivacy() { return <>
  <DocHead eyebrow="07 · WAITLIST" title="Waitlist Privacy Notice" intro="This notice explains what happens to the details you give us when you join the RYDO waitlist on this website. Once you download the app, our main Privacy Policy applies." />
  <Toc items={[['collect', 'What we collect'], ['use', 'How we use it'], ['share', 'Who we share it with'], ['keep', 'How long we keep it'], ['rights', 'Your rights']]} />
  <section id="collect"><h2>What we collect</h2>
    <p>Your name, email address, phone number, city and whether you want to ride, drive or deliver with RYDO. We also create a waitlist reference number and note which page you signed up from. We don’t ask for any payment or identity documents.</p>
  </section>
  <section id="use"><h2>How we use it</h2>
    <p>We use your details, with your consent, to add you to the waitlist, send you your waitlist pass, and tell you about RYDO’s launch in your city and how to get started as a rider, driver or courier. We won’t use them for anything unrelated, and we never sell them.</p>
  </section>
  <section id="share"><h2>Who we share it with</h2>
    <p>Your details are stored with Brevo, our email provider, and this website is hosted by Netlify. Both act only on our instructions and may store information outside Nigeria, including in the European Union, with appropriate safeguards. This website loads fonts from Google Fonts and does not use advertising or tracking cookies.</p>
  </section>
  <section id="keep"><h2>How long we keep it</h2>
    <p>We keep your waitlist details until RYDO launches in your city and you’ve had the chance to join, or until you unsubscribe or ask us to delete them, whichever comes first.</p>
  </section>
  <section id="rights"><h2>Your rights</h2>
    <p>You can unsubscribe at any time with the link in any of our emails. You can also ask us to show you, correct or delete your details by emailing <Mail subject="Waitlist privacy request" />. If you’re not happy with how we’ve handled your information, you can complain to the Nigeria Data Protection Commission (ndpc.gov.ng).</p>
  </section>
</>; }

function WaitlistTerms() { return <>
  <DocHead eyebrow="08 · WAITLIST" title="Waitlist Terms" intro="These terms apply when you use this website and join the RYDO waitlist." />
  <section><h2>What joining means</h2>
    <p>Joining the waitlist tells us you’re interested in RYDO. It doesn’t guarantee early access, a launch date in your city, a place in a queue, or work as a driver or courier. Your waitlist pass confirms that you’ve signed up; it isn’t a voucher or a booking.</p>
  </section>
  <section><h2>Your details</h2>
    <p>Please sign up only for yourself and give accurate details. By joining, you agree to receive emails about the waitlist, RYDO’s launch and getting started. You can unsubscribe at any time. See our <Link to="/policies/waitlist-privacy">Waitlist Privacy Notice</Link>.</p>
  </section>
  <section><h2>Using this website</h2>
    <p>Please don’t try to disrupt the website, access it without permission or submit anything harmful. The RYDO name, logo and content on this site belong to RYDO.</p>
  </section>
  <section><h2>When the app launches</h2>
    <p>When you download the RYDO app, our <Link to="/policies/terms">Terms of Service</Link> and <Link to="/policies/privacy">Privacy Policy</Link> will apply to your use of it, and drivers and couriers will go through our normal application checks.</p>
  </section>
  <section><h2>Changes and contact</h2>
    <p>We may update these terms or close the waitlist at any time. Questions? Email <Mail subject="Waitlist question" />.</p>
  </section>
</>; }

function Accessibility() { return <>
  <DocHead eyebrow="09 · ACCESSIBILITY" title="Accessibility" intro="We want everyone to be able to use RYDO, whatever their abilities." />
  <section><h2>What we do</h2>
    <p>We design the RYDO app and website with clear headings, readable text and colour contrast, labels for screen readers, support for larger text sizes, large tap targets, keyboard navigation on the web, and reduced motion when your device asks for it. We keep testing and improving as we grow.</p>
  </section>
  <section><h2>Tell us what isn’t working</h2>
    <p>If something in the app or on this website is hard to use, or you need help booking a trip in another way, email <Mail subject="Accessibility" /> or use Help and Support in the app. Tell us what you were trying to do and what device you were using, and we’ll help.</p>
  </section>
</>; }

/**
 * Opened from the RYDO app (its in-app browser adds ?app=1): no "Back to website" link, since the
 * browser's own Close button returns to the app. Remembered for the visit so policy-to-policy links keep it.
 */
function openedFromApp() {
  try {
    if (new URLSearchParams(window.location.search).get('app') === '1') sessionStorage.setItem('rydo-policy-in-app', '1');
    return sessionStorage.getItem('rydo-policy-in-app') === '1';
  } catch { return new URLSearchParams(window.location.search).get('app') === '1'; }
}
