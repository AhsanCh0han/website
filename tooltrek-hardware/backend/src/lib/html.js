'use strict';
/* Output-encoding helpers. Anything that came from a user or the database and
   goes into HTML, an attribute, XML or an inline <script> must pass through one of these. */

const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => HTML_ESC[c]);
}

/** Safe to embed inside <script type="application/ld+json">...</script>. */
function jsonForScript(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

module.exports = { escapeHtml, escapeXml: escapeHtml, jsonForScript };
