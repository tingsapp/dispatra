/** Dispatra-specific policies. Keep feature descriptions aligned with the deployed product. */
export const LEGAL_UPDATED = { iso: '2027-01-02', label: 'January 2, 2027' };

export const legalPolicies = {
  terms: {
    title: 'Terms and Conditions',
    introduction: 'Dispatra is a product of Tingsapp Inc., a corporation incorporated in British Columbia, Canada. Dispatra provides a truck dispatch service for motor carriers (the “Dispatch Service”) and dispatch software for dispatch companies, including company workspaces, carrier portals, driver applications, APIs and integrations (the “Workspace”). These Terms govern the website, the Dispatch Service and the Workspace (together, the “Services”). “We”, “us” and “our” mean Tingsapp Inc.; “you” means the person using the Services and, where applicable, the company they are authorized to represent.',
    sections: [
      {
        title: '1. Agreement and eligibility',
        text: 'By accepting these Terms or using the Services, you agree to them. If you do not agree, stop using the Services. You must be at least 18 and have reached the age of majority where you live. If you act for a carrier or a dispatch company, you confirm that you have authority to bind it. A separately signed agreement with Tingsapp Inc., such as a carrier dispatch agreement or a Workspace agreement, takes priority over these Terms to the extent of a conflict about the services it covers.',
      },
      {
        title: '2. Dispatcher, not a broker or carrier',
        text: 'Dispatra acts as a dispatcher and agent for the carrier. We are not a freight broker, freight forwarder, shipper or motor carrier, and we do not arrange transportation in our own name, take possession of freight or act as a party to the carrier’s contract of carriage. Every load is booked in the carrier’s name, under the carrier’s own operating authority, and the contract for each load is between the carrier and the broker or shipper. Brokers pay the carrier, or the carrier’s factoring company, directly. Using the Services does not make Tingsapp Inc. your carrier, broker, employer, insurer or guarantor.',
      },
      {
        title: '3. The Dispatch Service for carriers',
        text: 'When a carrier appoints Dispatra as its dispatcher, the carrier authorizes us, within its written instructions and any limits it sets (for example lanes, equipment, minimum rates and load types), to search load boards, contact brokers, negotiate rates, accept rate confirmations for the carrier, send the carrier’s setup packet and documents, assign loads to the carrier’s drivers in the driver app, and send the carrier’s invoices with the rate confirmation, bill of lading and proof of delivery to the broker or to the carrier’s factoring company. A letter of authority or power of attorney may be requested for these actions, and the carrier may revoke it by notice to us. People on our team make every broker call and send every broker email. We do not guarantee load volume, rates, miles, revenue, broker conduct or broker payment. The price and payment terms for the Dispatch Service are set out in the carrier’s dispatch agreement.',
      },
      {
        title: '4. Carrier responsibilities',
        text: 'The carrier remains responsible for its operating authority, registrations, safety rating, insurance (including liability and cargo coverage), permits, taxes and compliance with transportation, safety and employment law. The carrier decides whether its trucks and drivers can lawfully and safely perform a load; a driver may refuse a load that is unsafe or cannot be completed within hours-of-service limits. The carrier is responsible for its drivers, equipment, the freight in its care, cargo claims, detention and accessorial disputes with the broker, and the accuracy of the documents and information it gives us. Keep certificates and authority documents current and tell us promptly about any change, suspension or claim that affects booked or future loads.',
      },
      {
        title: '5. The Workspace for dispatch companies',
        text: 'The Workspace provides software to keep carriers with their documents, trucks and drivers, brokers, loads and their papers, carrier invoices, a carrier portal and the Dispatra driver app. Available features depend on your plan and configuration. A dispatch company using the Workspace runs its own dispatch business and is responsible for its agreements with carriers, its dealings with brokers, its staff and the records it keeps. Tingsapp Inc. does not dispatch, broker or carry loads recorded in another company’s Workspace.',
      },
      {
        title: '6. Accounts and permissions',
        text: 'Give accurate registration and company information and keep it current. Protect passwords, API credentials and devices, use individual accounts, and promptly report suspected misuse. Dispatchers, carriers and drivers sign in with their own accounts; the dispatch company creates and manages carrier and driver accounts and their access. You are responsible for activity you authorize and for promptly removing access that is no longer appropriate. Do not use another company’s workspace, carrier portal or records without permission. Account access remains subject to our security controls and the account’s access status.',
      },
      {
        title: '7. Workspace free trial',
        text: 'Free trial availability and duration for the Workspace are shown on the Plans page when you sign up. An accepted trial starts after successful email verification. You do not need a credit card to start it, and starting a trial does not authorize a charge. When the trial expires, an active paid subscription and a valid saved payment method are required to continue accessing the Workspace. Administrative suspension is separate from trial or payment eligibility. Trial expiry or restricted access does not automatically delete company records.',
      },
      {
        title: '8. Workspace subscription and payment method',
        text: 'The Plans page shows the offered monthly Workspace rate per registered vehicle and its currency, or asks you to contact us for pricing. Your company’s agreed rate, currency and start date govern its subscription; changes to the public default do not by themselves change an existing agreement. Applicable taxes and any additional commercial terms must be disclosed in the offer or agreement. Stripe hosts card setup and processes recurring subscription payments. When you authorize recurring billing, Stripe charges your company’s saved rate for each non-archived registered vehicle monthly after its recorded free trial ends. Inactive registered vehicles count; zero vehicles cost zero. Fleet and agreed-rate changes apply at the next renewal without mid-month charges. Replacing a card keeps the existing subscription. Contact Dispatra to pause or cancel; already paid periods are not automatically refunded. Failed payments may pause Workspace access until payment is recovered.',
      },
      {
        title: '9. Load boards, automation and AI',
        text: 'Dispatra software searches connected load boards through each board’s official access and may suggest which loads fit which trucks and drivers, read load details a dispatcher pastes in, estimate routes and travel times, show hours-of-service information from a connected ELD, and answer questions using records the user may see. Software and AI never call, email or negotiate with brokers. A person decides which loads to pursue and confirms every booking. Load postings, suggestions, AI outputs, addresses, travel estimates, ELD data and imported information can be incomplete, outdated or incorrect, and are not a guarantee of availability, rate, road suitability, legal driving time, arrival time or successful delivery. Drivers remain responsible for safe driving, hours-of-service compliance, vehicle suitability and lawful access. The public text assistant provides product information, cannot access accounts or records or carry out actions, and cannot amend an agreement or make binding commitments for Dispatra.',
      },
      {
        title: '10. Your records and permission to process them',
        text: 'You retain your rights in the records and content you provide, including carrier documents, rate confirmations, bills of lading, proofs of delivery, invoices, messages and photographs. You grant Tingsapp Inc. permission to host, copy, transmit and process that content as needed to provide, secure and support the Services, comply with law and carry out your authorized instructions, including sending load papers and invoices to the brokers and factoring companies involved in a load. This includes using service providers for enabled features, as described in the Privacy Policy. This permission does not give us ownership of your records or permission to publish private load records, messages or documents as marketing material. You must have the necessary rights and lawful authority to provide the information you submit, including required notices or permissions for drivers and other people whose information you submit. Avoid submitting unrelated sensitive information.',
      },
      {
        title: '11. Acceptable use',
        text: 'Use Dispatra only for lawful business purposes. Do not use the Services to re-broker or double-broker freight, misrepresent a carrier’s identity, authority or insurance, submit false documents, or book loads a carrier has not authorized. Do not upload unlawful content or malware, harass others, impersonate a user, evade access restrictions, extract other companies’ information, compromise credentials or disrupt the Services. Do not use load records or location information for unauthorized surveillance. Access load boards, APIs and integrations only with appropriate permission, within their terms and documented limits. You must follow applicable privacy, employment, transportation and communications laws when using the Services.',
      },
      {
        title: '12. Integrations and third-party services',
        text: 'Supported connections can include load boards, ELD and telematics providers, mailboxes used to send invoices, and other services. The company that connects a service is responsible for its authority to connect it and for following that service’s terms. Enabling an integration authorizes the data exchange needed for its disclosed functions. Review imported records, rates and synchronization results before relying on them. A listed or planned connector is not a promise that it is available, supports every record type or keeps both systems continuously synchronized; the enabled connection’s disclosed scope controls. Third-party services, including load boards, brokers’ systems and factoring companies, have their own terms, availability and privacy practices. Features can be affected by provider outages, revoked credentials, changed permissions or incompatible data. Disconnect integrations and revoke credentials when no longer needed; disconnecting does not automatically erase records already imported into Dispatra or copies delivered to another system.',
      },
      {
        title: '13. Dispatra intellectual property',
        text: 'Tingsapp Inc. or its licensors own the Dispatra software, interface, branding and documentation. Subject to these Terms and your agreement, you may use the Services for your company’s authorized operations. This permission does not transfer ownership or allow you to resell the Services, copy protected software or branding, or reverse engineer the software except where applicable law permits it. Your own content remains subject to section 10.',
      },
      {
        title: '14. Availability and warranties',
        text: 'We may maintain, update or change the Services, and access can be interrupted. Unless a separate agreement provides otherwise, the Services are supplied as available and without warranties of uninterrupted operation, error-free results, load availability or fitness for a particular purpose, to the extent permitted by law. Keep appropriate business continuity arrangements and copies of the records you need for your operations, including rate confirmations, bills of lading and proofs of delivery. Nothing in these Terms excludes a warranty or protection that applicable law does not allow us to exclude.',
      },
      {
        title: '15. Liability',
        text: 'To the extent permitted by law, Tingsapp Inc. is not liable for indirect or consequential losses, lost profits or business opportunities, cargo loss or damage, freight charges a broker or shipper fails to pay, fines or penalties arising from a carrier’s operations, or losses caused by load board, broker or third-party information. Our total liability for claims relating to the Services is limited to the greater of CAD 100 and the amounts you paid to us for the Services in the 12 months before the event giving rise to the claim, unless a separately signed agreement specifies otherwise. These limits do not apply to fraud, wilful misconduct or liability that cannot lawfully be limited. Mandatory statutory rights remain unaffected.',
      },
      {
        title: '16. Suspension, cancellation and records',
        text: 'We may restrict or suspend access, or stop dispatching for a carrier, for material breach, security risk, unlawful activity, amounts overdue under an agreement, a lapse in the carrier’s authority or insurance, or loss of access eligibility. Where reasonably possible, we will give notice and an opportunity to address the issue. Loads already booked for a carrier remain the carrier’s to complete with its broker. You may stop using Dispatra and contact us to end a dispatch agreement, cancel a Workspace subscription or request closure; logging out or removing a team member does not end an agreement. Amounts already due remain payable, subject to applicable law. Contact us about retrieving records before closure. Retention and privacy requests are handled as described in the Privacy Policy.',
      },
      {
        title: '17. Privacy and communications',
        text: 'Our Privacy Policy explains how Tingsapp Inc. handles personal information through Dispatra. Carriers and dispatch companies are responsible for giving appropriate notices to, and obtaining any required permissions from, their drivers, employees and contractors. We use account contact details for verification, security, service, load and billing communications. Optional marketing communications are subject to applicable consent and unsubscribe requirements; essential account and load messages may continue after you opt out of marketing.',
      },
      {
        title: '18. Governing law and disputes',
        text: 'These Terms are governed by British Columbia law and the federal laws of Canada applicable there, subject to any mandatory protections in your jurisdiction. Contact us first so we can try to resolve a dispute. Unless applicable law requires another forum or a signed agreement states otherwise, disputes may be brought before the courts of British Columbia. Nothing here prevents you from using a regulator, tribunal or other remedy available under mandatory law.',
      },
      {
        title: '19. Updates and general terms',
        text: 'We will date revisions to these Terms and provide notice of material changes where required. Revised terms apply from the notified effective date; any further acceptance required by law will be requested. If you do not accept a revision, stop using the Services and contact us about ending your agreement. An unenforceable provision does not invalidate the rest, and failure to enforce a provision is not a waiver. Provisions concerning accrued amounts, intellectual property, liability and disputes continue as applicable after use ends.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    introduction: 'Dispatra is a product of Tingsapp Inc., a British Columbia, Canada corporation. Tingsapp Inc. (“we”, “us” or “our”) operates Dispatra and is accountable for personal information under its control. This Policy explains information handling through the Dispatra website, the truck dispatch service for carriers, the dispatch workspace, carrier portals, driver applications, APIs, integrations and support. It covers visitors, account holders, carriers and their drivers, broker and factoring contacts, and other people identified in load records.',
    sections: [
      {
        title: '1. Our role and your company’s role',
        text: 'We handle account, service administration, security and support information to operate Dispatra. When we dispatch for a carrier, we handle the carrier’s, its drivers’ and its brokers’ information to find, book and document the carrier’s loads on its behalf. When a dispatch company uses the Dispatra workspace, that company decides what information to put in its workspace, which people may access it, and which integrations and automation to enable, and we process those records to provide the service to that company. Carriers and dispatch companies have their own obligations for their workforce and business contacts. This Policy addresses Dispatra; separate Tingsapp services and external providers may have different notices. We apply Canadian privacy requirements, including British Columbia’s PIPA and PIPEDA where applicable.',
      },
      {
        title: '2. Account and business information',
        text: 'We receive names, email addresses, optional phone numbers and addresses, company details, workspace identifiers, team profiles, permissions and settings from registration, account management and company administrators. Authentication uses password hashes and session records. We also process verification, password-reset and security events, agreements and subscription arrangements, and support correspondence. We collect information directly from users and from the company or other authorized participants who create or manage their accounts.',
      },
      {
        title: '3. Carrier documents and load records',
        text: 'Carrier records can include the company’s legal name, contacts, operating authority and registration numbers, insurance certificates, tax forms, letters of authority or powers of attorney, factoring company details, trucks, trailers, equipment and driver profiles. Load records can include broker names and contacts, pickup and delivery locations, dates and appointment times, equipment, weights, commodity descriptions, reference numbers, agreed rates, load status, rate confirmations, bills of lading, proofs of delivery such as photographs, signatures, recipient names and notes, and carrier invoices. Operational and support chats store message content, sender identity, conversation participants, timestamps and read positions. Load board connections supply posted load details and related broker contact information. ELD and telematics connections can supply driver hours-of-service clocks and related status. We also handle the connection identifiers, credentials or authorization tokens needed to maintain connections you enable. The information received depends on the connection’s supported scope and what the company and its users provide.',
      },
      {
        title: '4. Driver location',
        text: 'Enabled driver tracking uses precise device location, accuracy, capture times and related duty and route activity to support dispatch, load progress and arrival visibility. Signing in or going On Duty alone does not start GPS tracking. In the native driver app, starting a route requests location permission and starts sharing; driver-started sharing can continue in the background while the route is in progress. Finishing the route stops sharing while leaving the driver On Duty. Going Off Duty or logging out stops local tracking, including when offline; previously captured samples may synchronize later. A dispatcher status change or push notification cannot start tracking. Drivers can also stop sharing or revoke device permissions. Authorized dispatchers and the driver’s carrier may see location permitted by their role and the load’s status. Disabling location can limit route execution, arrival confirmation and tracking features.',
      },
      {
        title: '5. Camera, notifications and other device permissions',
        text: 'The driver app requests camera access for proof-of-delivery photographs and document pictures, and collects signatures or recipient details entered as delivery evidence. When notifications are enabled, we use device notification tokens and notification services to deliver operational alerts. You can manage these permissions in device settings; declining them can limit the corresponding feature. A portal map may request a one-time browser location to center the map when no saved location is available. That fallback is used for the map and is not saved as a driver tracking record or sent to the Dispatra API. Mapping providers may receive the map requests needed to display the area.',
      },
      {
        title: '6. Technical information and browser storage',
        text: 'Our servers and service infrastructure may process IP addresses, browser and device information, request times, error details, authentication events and usage or audit records. Dispatra uses session cookies for sign-in and browser storage for preferences and workspace interface state. Driver applications can retain pending operational actions and evidence locally until synchronized. Browser and device controls let you clear stored data, but doing so may sign you out, reset preferences or affect unsynchronized work. We will provide any additional notice or consent controls required before introducing optional tracking technologies.',
      },
      {
        title: '7. Why we use information',
        text: 'We use information to verify and administer accounts, maintain company and role access, dispatch carriers’ trucks, search load boards, book and document loads in the carrier’s name, assign loads to drivers, monitor load progress, send load papers and invoices to brokers and factoring companies, manage agreements, trials and subscriptions, communicate service updates, handle support, diagnose failures and secure the platform. Operational and audit records help explain actions, investigate misuse and resolve disputes, including rate, detention and payment disputes. Information may also be used to meet legal obligations and establish or defend legal claims. We limit collection and use to reasonable purposes connected with the service and any other purposes for which the required consent is obtained.',
      },
      {
        title: '8. AI-assisted features',
        text: 'When AI features are used, relevant information is sent to the configured AI service provider, currently OpenAI. Load matching can send load details and relevant truck, driver and hours-of-service facts to rank which loads fit which trucks. Reading a pasted load sends the pasted text to extract its details into the load form. Workspace conversations can send relevant operational facts, user questions and conversation context to generate answers. Service diagnostics may also be processed to help identify technical problems. AI is never used to call, email or negotiate with brokers. Dispatra retains operational, communication and automation records needed for its features and audit history. AI processing is subject to provider terms and retention practices as well as our service arrangements; disabling an AI feature does not erase information already processed. Avoid entering unrelated personal or sensitive information in prompts or pasted text.',
      },
      {
        title: '9. Public text conversations',
        text: 'When you use the public assistant, your messages and recent conversation context are sent to OpenAI to generate a response. Public text chat history is held in the current page session; New chat clears that interface history. If you request help that needs our team, text chat collects a follow-up email and saves a numbered support ticket with a concise issue summary. We email that request to contact@dispatra.com for follow-up. Clearing the chat does not delete a saved support ticket. The public assistant has no access to accounts or load records. Do not provide private load details, credentials or other sensitive information in public chat.',
      },
      {
        title: '10. Who can receive information',
        text: 'Dispatchers and authorized users receive records within their roles. Carriers see their own loads, documents, trucks, drivers and invoices in the carrier portal. Drivers receive the details of loads assigned to them. Brokers receive the carrier’s setup packet, documents and load details needed to book and complete a load, and the carrier’s invoice with its rate confirmation, bill of lading and proof of delivery; the carrier’s factoring company receives the same papers when the carrier factors its invoices. Invoices can be emailed from the dispatch company’s own mailbox. Workspace messages are visible to authorized participants. Our authorized personnel and contractors may access information for dispatch, support, service administration and security. Service providers process information for hosting, storage, maps and routing, AI, email, notifications and subscription billing. These include Google Maps for maps, addresses and routes; TomTom for truck routing and traffic estimates using stop or driver coordinates and vehicle characteristics; OpenAI for AI features; Stripe for subscription payments; and Google Firebase and Apple notification services for mobile alerts. Connected load boards and ELD or telematics providers, such as Samsara, exchange the information needed for the functions you authorize.',
      },
      {
        title: '11. Payment-method information',
        text: 'When Workspace card setup is available and you choose it, card details are entered on Stripe’s hosted page. Dispatra receives provider references and limited information such as card brand, last four digits, expiry, subscription status and payment history to manage the company’s subscription. Dispatra does not receive the full card number or security code through this setup flow. Explicit recurring-billing authorization permits monthly subscription charges after the recorded trial ends. Stripe’s own privacy notice applies to its processing. Brokers pay carriers, or their factoring companies, directly; Dispatra does not collect or hold freight payments.',
      },
      {
        title: '12. Other disclosures and external services',
        text: 'We may disclose information when legally required, to respond to lawful requests, to protect people or investigate fraud, identity misuse, double brokering and security incidents, or to obtain professional advice. A business transfer may involve relevant records with appropriate legal protections. We may also disclose information at your authorized direction or with the required consent. Connecting services or following external links involves providers with their own policies. Common ownership of Dispatra and Tingsapp does not by itself authorize unrelated marketing uses of load or carrier records.',
      },
      {
        title: '13. Processing locations',
        text: 'Dispatra and the providers supporting enabled features may process information in Canada, the United States or other countries where their infrastructure or personnel operate, and cross-border loads involve brokers and facilities in more than one country. Information processed outside your jurisdiction can be subject to local laws and lawful government access. We remain responsible for information handled on our behalf and use appropriate service arrangements and safeguards. This Policy does not promise that all information remains in Canada. Contact us with questions about the providers or processing arrangements relevant to your account.',
      },
      {
        title: '14. Retention and closure',
        text: 'Retention depends on the record and its purpose, the service relationship, legal, tax and accounting requirements, and any active claim, dispute or security investigation. Rate confirmations, bills of lading, proofs of delivery and invoices may be kept for the periods transportation, tax and accounting rules require. Ending an agreement, trial expiry, account suspension, integration disconnection or cancellation does not immediately erase records. We retain information while reasonably needed to provide the service or satisfy legal, accounting, security and dispute requirements, then delete or de-identify it subject to lawful retention and backup cycles. Contact us to request closure, deletion or information about the retention applicable to specific records. Stopping future location sharing does not automatically delete previous load history.',
      },
      {
        title: '15. Security',
        text: 'We use safeguards appropriate to the information and service, including authenticated access, company and role restrictions, password hashing and security logging. Access is limited according to operational needs. No system can promise complete security. Protect your credentials and devices, grant only appropriate permissions and report suspected incidents promptly, including suspected impersonation of your carrier or our dispatchers. We will assess personal-information incidents and provide notifications and records where required by applicable law.',
      },
      {
        title: '16. Choices, access and complaints',
        text: 'Subject to applicable law, you may ask to access or correct your personal information, withdraw consent where processing depends on it, or request deletion where available. Where applicable law provides additional rights, you may also request a portable copy, object to or restrict processing, or ask for review of a decision affecting your rights. Some information may need to be retained, and withdrawing necessary permissions can limit service. For records managed by a carrier or dispatch company, you may contact that company or contact us so we can address our responsibilities and coordinate with it. Describe the information and account concerned; an authorized representative may contact us with evidence of their authority. We may verify identity, respond within applicable legal time limits and explain any lawful limits on a request. You may raise an unresolved concern with the Office of the Information and Privacy Commissioner for British Columbia, the Office of the Privacy Commissioner of Canada or another regulator with jurisdiction. Exercising a privacy right does not waive your other legal rights.',
      },
      {
        title: '17. Children and communications preferences',
        text: 'Dispatra accounts are intended for adults using business dispatch services and software. We do not knowingly invite children to register or submit personal information; contact us if a child’s information has been provided inappropriately. You may unsubscribe from optional promotional messages using their instructions or by contacting us. Verification, security, account, load and other necessary service messages may still be sent.',
      },
      {
        title: '18. Changes to this Policy',
        text: 'We will update the date when this Policy changes and give additional notice where required. Where a new purpose or feature requires consent, we will seek it before the relevant processing. Reading or continuing to use the service does not replace a separate consent required by law. Review this Policy alongside the notices and permission requests shown for the features you enable.',
      },
    ],
  },
} as const;
