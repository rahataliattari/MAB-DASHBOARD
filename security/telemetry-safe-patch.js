/*
 * MAB Dashboard — privacy-safe activity labels
 *
 * Review-branch patch only. This file is NOT loaded by index.html yet.
 * Integration point: replace AG(c)'s existing lab(el) function and the
 * hashchange logger with the snippets below, then test before deployment.
 *
 * Purpose: never transmit visible text, input names, placeholders, IDs,
 * table contents, or URL fragments as activity-event values.
 */
function safeActivityLabel(el) {
  try {
    var k = el && el.closest
      ? el.closest('button,a,[role=button],input,textarea,select,label')
      : el;
    k = k || el;
    var tag = k && k.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return 'form_control';
    if (tag === 'SELECT') return 'select_control';
    if (tag === 'BUTTON' || (k && k.getAttribute && k.getAttribute('role') === 'button')) return 'button';
    if (tag === 'A') return 'link';
    if (tag === 'LABEL') return 'form_label';
    return 'ui_element';
  } catch (e) {
    return 'ui_element';
  }
}

// Replace:
// window.addEventListener('hashchange', function(){ lg('page', location.hash); });
// With:
window.addEventListener('hashchange', function () {
  lg('page', 'route_change');
});
