// Emails Council Handyman when a new quote request arrives.
// Uses Cloudflare Email Service (the EMAIL binding). If the binding or addresses
// aren't set up yet, it does nothing and the request is still saved.

export async function notifyNewRequest(env, req, photoCount, siteUrl) {
  if (!env.EMAIL || !env.NOTIFY_TO || !env.NOTIFY_FROM) return false;

  const lines = [
    `New quote request ${req.reference}`,
    '',
    `Council: ${req.council}`,
    `Contact: ${req.contact_name}${req.contact_role ? ' (' + req.contact_role + ')' : ''}`,
    `Email: ${req.email}`,
    req.phone ? `Phone: ${req.phone}` : null,
    '',
    `Type of work: ${req.category}`,
    `Urgency: ${req.urgency}`,
    `Summary: ${req.title}`,
    '',
    req.description,
    '',
    `Location: ${req.location_text}`,
    req.lat != null ? `Map: https://www.openstreetmap.org/?mlat=${req.lat}&mlon=${req.lng}#map=18/${req.lat}/${req.lng}` : 'No map pin placed',
    req.access_notes ? `Access notes: ${req.access_notes}` : null,
    req.meeting_date ? `Next council meeting: ${req.meeting_date}` : null,
    req.po_number ? `Reference / PO: ${req.po_number}` : null,
    `Photos attached to the request: ${photoCount}`,
    '',
    `Open it: ${siteUrl}/admin/job?id=${req.id}`,
  ].filter((l) => l !== null);

  try {
    await env.EMAIL.send({
      from: { email: env.NOTIFY_FROM, name: 'Council Handyman website' },
      to: env.NOTIFY_TO,
      replyTo: req.email,
      subject: `Quote request ${req.reference}: ${req.title} (${req.council})`,
      text: lines.join('\n'),
    });
    return true;
  } catch (e) {
    console.error('Notification email failed', e && e.code, e && e.message);
    return false;
  }
}
