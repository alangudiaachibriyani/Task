// ===== Tasks 2027: ticket card, its actions, activity log, and the New task form =====
// Shared by the staff page and (later) the admin page.
(function () {
  const A = window.AAB, esc = A.esc, q = A.q;

  const LABEL = {
    Created: 'Task created', DueAccepted: 'Accepted the due date', DueChangedByOwner: 'Changed the due date',
    DueChangedByAdmin: 'Admin changed the due date', DueAutoAccepted: 'Due date accepted automatically',
    ReminderSent: 'Reminder sent', StatusChanged: 'Status changed', StatusRequested: 'Asked for a status change',
    RequestApproved: 'Request approved', RequestRejected: 'Request rejected', Resumed: 'Resumed from hold',
    Reassigned: 'Reassigned', PenaltyApplied: '\u221210 applied', Scored: 'Scored', Comment: 'Comment'
  };

  function isClosed(t) { return t.Status === 'Completed' || t.Status === 'Cancelled'; }
  function dueOf(t) { return String(t.Due_Date).slice(0, 10); }
  function stClass(s) {
    return s === 'Opened' ? 'st-opened' : s === 'Work in progress' ? 'st-work' : s === 'Hold' ? 'st-hold' : s === 'Completed' ? 'st-completed' : 'st-cancelled';
  }

  function dueInfo(t) {
    if (isClosed(t)) return null;
    if (t.Status === 'Hold') return { cls: 'idle', text: 'Paused' };
    const d = A.dayDiff(A.todayStr(), dueOf(t));
    if (d > 1) return { cls: 'ok', text: d + ' days left' };
    if (d === 1) return { cls: 'soon', text: 'Due tomorrow' };
    if (d === 0) return { cls: 'soon', text: 'Due today' };
    return { cls: 'late', text: (-d) + ' day' + (d === -1 ? '' : 's') + ' overdue' };
  }

  // ---------- projected score strip ----------
  function scoreBlock(t) {
    if (isClosed(t) || t.Pending_Request === 'Reassign') return '';
    const due = dueOf(t), c = Number(t.Counted_Days), today = A.todayStr();
    const re = Number(t.Reassign_Count) > 0, w = A.scoreWindow(due, c);
    if (t.Status === 'Hold') return '';        // the hold banner already says the clock is paused
    const segs = [
      { k: 's100', pts: '100', cap: 'by ' + A.fmtShort(w.s100), to: w.s100 },
      { k: 's50', pts: '50', cap: 'by ' + A.fmtShort(w.s50), to: w.s50 }
    ];
    if (w.s0 !== w.s50) segs.push({ k: 's0', pts: '0', cap: 'by ' + A.fmtShort(w.s0), to: w.s0 });
    segs.push({
      k: 'sneg', pts: re ? '0' : '\u221210', to: null,
      cap: re ? 'after ' + A.fmtShort(w.s0) + ' \u00b7 no further penalty' : 'from ' + A.fmtShort(w.pen) + ' \u00b7 task is reassigned'
    });
    let cur = segs.findIndex(function (s) { return s.to && today <= s.to; });
    if (cur < 0) cur = segs.length - 1;
    let head;
    const k = segs[cur].k;
    if (k === 's100') head = today === due ? 'Due today. Finish today to score <b>100</b>.' : 'Finish by <b>' + A.fmtDate(due) + '</b> to score <b>100</b>.';
    else if (k === 's50') head = 'Overdue. Finish by <b>' + A.fmtDate(w.s50) + '</b> to score <b>50</b>.';
    else if (k === 's0') head = 'Overdue. Finishing now scores <b>0</b>. Last day for 0: <b>' + A.fmtDate(w.s0) + '</b>.';
    else head = re ? 'Beyond the limit. Finishing now scores <b>0</b>. No further penalty.' : 'Beyond the 50% limit. \u221210 applies and the task is reassigned.';
    const cells = segs.map(function (s, i) {
      const cls = (k === 'sneg' && re && s.k === 'sneg') ? 's0' : s.k;
      return '<div class="seg ' + cls + (i === cur ? ' now' : i < cur ? ' done' : '') + '"><span class="pts">' + s.pts + '</span><span class="cap">' + esc(s.cap) + '</span></div>';
    }).join('');
    return '<div class="score"><div class="score-head">' + head + '</div><div class="strip">' + cells + '</div></div>';
  }

  function resultBlock(t) {
    if (t.Status === 'Cancelled') {
      return '<div class="final"><div><b>Cancelled</b><small>No score for a cancelled task. Closed ' + esc(A.fmtStamp(t.Closed_At)) + '.</small></div></div>';
    }
    if (t.Status !== 'Completed') return '';
    const s = t.Score === '' || t.Score == null ? null : Number(t.Score);
    const late = Math.max(0, A.dayDiff(dueOf(t), String(t.Closed_At).slice(0, 10)));
    const cls = s === 100 ? 'good' : s != null && s < 0 ? 'bad' : 'mid';
    const when = 'Completed ' + A.fmtStamp(t.Closed_At) + ' \u00b7 due ' + A.fmtShort(dueOf(t)) + (late > 0 ? ' \u00b7 ' + late + ' day' + (late > 1 ? 's' : '') + ' late' : ' \u00b7 on time');
    return '<div class="final ' + cls + '"><span class="big">' + (s == null ? '\u2013' : s < 0 ? '\u2212' + Math.abs(s) : s) + '</span><div><b>Score</b><small>' + esc(when) + '</small></div></div>';
  }

  function banners(t, me, admin) {
    const out = [], own = t.Owner === me;
    function b(cls, html) { out.push('<div class="banner ' + cls + '">' + html + '</div>'); }
    if (!isClosed(t)) {
      if (t.Pending_Request === 'Reassign') {
        b('bad', own ? '<b>\u221210 applied.</b> This task is beyond the 50% limit and is waiting for the admin to reassign it.'
                     : '<b>\u221210 applied to ' + esc(t.Owner) + '.</b> Waiting for the admin to reassign this task.');
      } else if (t.Pending_Request === 'Hold' || t.Pending_Request === 'Cancel') {
        b('warn', admin ? '<b>' + esc(t.Owner) + '</b> has requested to <b>' + (t.Pending_Request === 'Hold' ? 'put this task on hold' : 'cancel this task') + '</b>. Open Activity &amp; comments to read the reason, then approve or reject.'
                        : 'A <b>' + esc(t.Pending_Request.toLowerCase()) + '</b> request is waiting for admin approval.');
      }
      if (t.Status === 'Hold') b('hold', admin ? 'On hold. Use Resume to set a new due date and restart the clock.' : 'On hold. The admin will set a new due date when the task resumes.');
      if (t.Accept_Status === 'Pending') {
        b('', own ? 'Please accept the due date, or change it once with a reason. If you do nothing it is accepted automatically at <b>' + esc(A.fmtStamp(t.Accept_Deadline)) + '</b>.'
                  : 'Waiting for ' + esc(t.Owner) + ' to accept the due date. It is accepted automatically at ' + esc(A.fmtStamp(t.Accept_Deadline)) + '.');
      }
    }
    if (t.Reassigned_From) b('', 'Reassigned from ' + esc(t.Reassigned_From));
    return out.join('');
  }

  function actions(t, me, admin) {
    const own = t.Owner === me, btns = [];
    if (admin && !isClosed(t)) {
      if (t.Pending_Request === 'Hold' || t.Pending_Request === 'Cancel') {
        btns.push('<button class="btn green sm" data-act="approve">Approve ' + t.Pending_Request.toLowerCase() + '</button>');
        btns.push('<button class="btn red sm" data-act="reject">Reject</button>');
      } else if (t.Pending_Request === 'Reassign') {
        btns.push('<button class="btn sm" data-act="reassign">Reassign task</button>');
      } else if (t.Status === 'Hold') {
        btns.push('<button class="btn green sm" data-act="resume">Resume with new date</button>');
      } else {
        btns.push('<button class="btn ghost sm" data-act="admindue">Change due date</button>');
      }
    }
    if (!isClosed(t) && own && t.Pending_Request === 'None' && t.Status !== 'Hold') {
      if (t.Accept_Status === 'Pending') {
        btns.push('<button class="btn green sm" data-act="accept">Accept due date</button>');
        btns.push('<button class="btn ghost sm" data-act="changedue">Change due date (once)</button>');
      }
      if (t.Status === 'Opened') btns.push('<button class="btn sm" data-act="start">Start work</button>');
      btns.push('<button class="btn green sm" data-act="complete">Mark completed</button>');
      btns.push('<button class="btn ghost sm" data-act="hold">Request hold</button>');
      btns.push('<button class="btn ghost sm" data-act="cancel">Request cancel</button>');
    }
    btns.push('<span class="spacer"></span><button class="btn ghost sm" data-act="activity">Activity &amp; comments</button>');
    return '<div class="actions">' + btns.join('') + '</div>';
  }

  // ---------- the ticket card ----------
  function html(t, user) {
    const di = dueInfo(t), closed = isClosed(t);
    const pr = String(t.Priority || '').toLowerCase(), wt = String(t.Weightage || '').toLowerCase();
    const attach = t.Attachment_Link ? '<a class="t-attach" href="' + esc(t.Attachment_Link) + '" target="_blank" rel="noopener">Open attachment link</a>' : '';
    return '<article class="ticket' + (closed ? ' closed' : '') + '" data-id="' + esc(t.Task_ID) + '" data-prio="' + esc(t.Priority) + '">' +
      '<div class="t-top"><div class="t-main"><span class="t-id">' + esc(t.Task_ID) + '</span>' +
      '<div class="t-subject">' + esc(t.Subject) + '</div>' +
      (t.Description ? '<div class="t-desc">' + esc(t.Description) + '</div>' : '') + attach +
      '<div class="chips"><span class="chip ' + esc(pr) + '">' + esc(t.Priority) + '</span><span class="chip w-' + esc(wt) + '">' + esc(t.Weightage) + ' weightage</span>' +
      '<span class="chip ' + stClass(t.Status) + '">' + esc(t.Status) + '</span></div></div>' +
      '<div class="due"><small>Due date</small><b>' + esc(A.fmtDate(dueOf(t))) + '</b>' + (di ? '<span class="pill ' + di.cls + '">' + di.text + '</span>' : '') + '</div></div>' +
      '<div class="meta"><span>Owner <b>' + esc(t.Owner) + '</b></span><span>Assigned by <b>' + esc(t.Created_By) + '</b></span>' +
      '<span>Created ' + esc(A.fmtStamp(t.Created_At)) + '</span><span>Counted days <b>' + esc(t.Counted_Days) + '</b></span></div>' +
      banners(t, user.name, user.role === 'admin') + scoreBlock(t) + resultBlock(t) + actions(t, user.name, user.role === 'admin') + '</article>';
  }

  // ---------- activity log ----------
  function rowHtml(r) {
    const c = r.Action === 'Comment';
    let detail = '';
    if (!c) {
      if (r.Old_Value && r.New_Value) detail = esc(r.Old_Value) + ' \u2192 ' + esc(r.New_Value);
      else if (r.New_Value) detail = esc(r.New_Value);
    }
    return '<li class="' + (c ? 'c' : '') + '"><div class="when">' + esc(A.fmtStamp(r.Timestamp)) + ' \u00b7 ' + esc(r.By) + '</div>' +
      '<div class="what"><b>' + esc(LABEL[r.Action] || r.Action) + '</b>' + (detail ? ' \u00b7 ' + detail : '') + '</div>' +
      (r.Comment ? '<div class="txt">' + esc(r.Comment) + '</div>' : '') + '</li>';
  }

  function loadLog(box, id) {
    return A.call('getTaskLog', { task_id: id }).then(function (rows) {
      box.innerHTML = '<ul class="tl">' + rows.map(rowHtml).join('') + '</ul>' +
        '<div class="cbox"><textarea maxlength="500" placeholder="Write a comment..."></textarea><button class="btn sm" data-post>Post</button></div>' +
        '<div class="hint">Comments are emailed to the other person in a batch within about 10 minutes.</div>';
      const ta = q('textarea', box), btn = q('[data-post]', box);
      btn.addEventListener('click', function () {
        const text = ta.value.trim();
        if (!text) { A.toast('Write a comment first', 'err'); return; }
        A.busy(btn, function () {
          return A.call('addComment', { task_id: id, comment: text }).then(function () { A.toast('Comment added'); return loadLog(box, id); });
        });
      });
    }).catch(function (e) { box.innerHTML = '<div class="hint">' + esc(e.message) + '</div>'; });
  }

  // ---------- action dialogs ----------
  function send(btn, modalObj, ctx, action, params, okMsg) {
    return A.busy(btn, function () {
      return A.call(action, params).then(function (res) {
        modalObj.close();
        if (res && res.penalized) A.toast(res.message, 'err');
        else if (res && res.requested) A.toast('Request sent to the admin');
        else A.toast(okMsg || 'Done');
        return ctx.reload();
      });
    });
  }

  function acceptDialog(t, ctx) {
    const m = A.modal('Accept the due date',
      '<p class="note">You will own this task and it is due on <b>' + esc(A.fmtDate(dueOf(t))) + '</b>. After accepting, the due date is locked for you. Only the admin can change it.</p>',
      '<button class="btn ghost" data-close>Back</button><button class="btn green" id="mGo">Accept</button>');
    q('#mGo', m.el).addEventListener('click', function (e) { send(e.currentTarget, m, ctx, 'acceptDue', { task_id: t.Task_ID }, 'Due date accepted'); });
  }

  function changeDueDialog(t, ctx) {
    const today = A.todayStr(), created = String(t.Created_At).slice(0, 10);
    const m = A.modal('Change the due date',
      '<p class="note">You can change the due date <b>once</b>, and only before accepting it. The new date is final, with no approval needed.</p>' +
      '<div class="field"><label>New due date</label><input type="date" id="mDate" min="' + today + '" value="' + dueOf(t) + '"></div>' +
      '<div class="preview" id="mPrev"></div>' +
      '<div class="field"><label>Reason</label><textarea id="mReason" maxlength="500" placeholder="Why does the date need to change?"></textarea></div>' +
      '<p class="form-err" id="mErr"></p>',
      '<button class="btn ghost" data-close>Back</button><button class="btn" id="mGo">Save new date</button>');
    const dEl = q('#mDate', m.el), prev = q('#mPrev', m.el), err = q('#mErr', m.el);
    m.el.addEventListener('input', function () { err.style.display = 'none'; });
    function upd() {
      if (!dEl.value) { prev.innerHTML = ''; return; }
      const c = A.countedDays(created, dEl.value, 2), w = A.scoreWindow(dEl.value, c);
      prev.innerHTML = 'Counted days <b>' + c + '</b>. Score 100 by <b>' + A.fmtShort(w.s100) + '</b>, 50 by <b>' + A.fmtShort(w.s50) + '</b>' +
        (w.s0 !== w.s50 ? ', 0 by <b>' + A.fmtShort(w.s0) + '</b>' : '') + '. After that \u221210 and the task is reassigned.';
    }
    dEl.addEventListener('input', upd); upd();
    q('#mGo', m.el).addEventListener('click', function (e) {
      const reason = q('#mReason', m.el).value.trim();
      err.style.display = 'block';
      if (!dEl.value || dEl.value < today) { err.textContent = 'Choose a date from today onwards.'; return; }
      if (dEl.value === dueOf(t)) { err.textContent = 'That is the same as the current due date.'; return; }
      if (!reason) { err.textContent = 'Please give a reason.'; return; }
      err.style.display = 'none';
      send(e.currentTarget, m, ctx, 'changeDueOnce', { task_id: t.Task_ID, new_due: dEl.value, reason: reason }, 'Due date changed');
    });
  }

  function completeDialog(t, ctx) {
    const today = A.todayStr(), pts = A.pointsOn(today, dueOf(t), Number(t.Counted_Days), Number(t.Reassign_Count) > 0);
    let msg, cls = '';
    if (pts === 100) msg = 'Finishing today is on time. You will score <b>100</b>.';
    else if (pts === 50) msg = 'This is late. You will score <b>50</b>.';
    else if (pts === 0) msg = 'This is late. You will score <b>0</b>.';
    else { msg = 'This task is already beyond the 50% limit. Continuing applies <b>\u221210</b> and the admin will reassign it. It will not be marked completed.'; cls = ' warn'; }
    const m = A.modal(pts < 0 ? 'Task is beyond the limit' : 'Mark as completed',
      '<div class="banner' + cls + '" style="margin:0 0 12px">' + msg + '</div>' +
      '<div class="field"><label>Note <span class="opt">(optional)</span></label><textarea id="mNote" maxlength="500"></textarea></div>',
      '<button class="btn ghost" data-close>Back</button><button class="btn ' + (pts < 0 ? 'red' : 'green') + '" id="mGo">' + (pts < 0 ? 'Continue' : 'Mark completed') + '</button>');
    q('#mGo', m.el).addEventListener('click', function (e) {
      send(e.currentTarget, m, ctx, 'setStatus', { task_id: t.Task_ID, status: 'Completed', comment: q('#mNote', m.el).value.trim() }, 'Task completed');
    });
  }

  function reasonDialog(t, ctx, kind) {
    const hold = kind === 'hold';
    const m = A.modal(hold ? 'Request hold' : 'Request cancel',
      '<p class="note">The admin must approve this. ' + (hold ? 'While on hold the due-date clock is paused and the admin sets a new date when the task resumes.' : 'A cancelled task has no score.') + '</p>' +
      '<div class="field"><label>Reason</label><textarea id="mReason" maxlength="500" placeholder="Please explain why"></textarea></div><p class="form-err" id="mErr"></p>',
      '<button class="btn ghost" data-close>Back</button><button class="btn" id="mGo">Send request</button>');
    q('#mGo', m.el).addEventListener('click', function (e) {
      const reason = q('#mReason', m.el).value.trim();
      if (!reason) { const er = q('#mErr', m.el); er.textContent = 'Please give a reason.'; er.style.display = 'block'; return; }
      send(e.currentTarget, m, ctx, 'setStatus', { task_id: t.Task_ID, status: hold ? 'Hold' : 'Cancelled', comment: reason });
    });
  }


  // ---------- admin dialogs ----------
  function roundUpEven(n) { return Math.max(Math.ceil(n / 2) * 2, 2); }
  function previewHtml(due, c) {
    const w = A.scoreWindow(due, c);
    return 'Counted days <b>' + c + '</b>. Score 100 by <b>' + A.fmtShort(w.s100) + '</b>, 50 by <b>' + A.fmtShort(w.s50) + '</b>' +
      (w.s0 !== w.s50 ? ', 0 by <b>' + A.fmtShort(w.s0) + '</b>' : '') + '. After that \u221210 and the task is reassigned.';
  }

  function decideDialog(t, ctx, approve) {
    const what = t.Pending_Request.toLowerCase();
    const m = A.modal(approve ? 'Approve ' + what : 'Reject ' + what + ' request',
      '<p class="note">' + (approve
        ? (t.Pending_Request === 'Hold' ? 'The task goes on hold and its clock pauses. You will set a new due date when it resumes.' : 'The task is cancelled. A cancelled task has no score.')
        : 'The request is declined and ' + esc(t.Owner) + ' continues with the task as before.') + '</p>' +
      '<div class="field"><label>Comment <span class="opt">(optional)</span></label><textarea id="mNote" maxlength="500"></textarea></div>',
      '<button class="btn ghost" data-close>Back</button><button class="btn ' + (approve ? 'green' : 'red') + '" id="mGo">' + (approve ? 'Approve' : 'Reject') + '</button>');
    q('#mGo', m.el).addEventListener('click', function (e) {
      send(e.currentTarget, m, ctx, 'decideRequest', { task_id: t.Task_ID, approve: approve ? 'true' : 'false', comment: q('#mNote', m.el).value.trim() }, approve ? 'Request approved' : 'Request rejected');
    });
  }

  // shared date dialog: resume (new date) and admin change due
  function adminDateDialog(t, ctx, mode) {
    const today = A.todayStr(), resume = mode === 'resume';
    const m = A.modal(resume ? 'Resume the task' : 'Change the due date',
      '<p class="note">' + (resume ? 'Choose the new due date. The score dates follow it.' : 'As admin you can move the due date. The counted days move by the same number of days, so the score windows stay fair.') + '</p>' +
      '<div class="field"><label>New due date</label><input type="date" id="mDate" min="' + today + '" value="' + (dueOf(t) < today ? today : dueOf(t)) + '"></div>' +
      '<div class="preview" id="mPrev"></div>' +
      '<div class="field"><label>' + (resume ? 'Comment' : 'Reason') + (resume ? ' <span class="opt">(optional)</span>' : '') + '</label><textarea id="mReason" maxlength="500"></textarea></div><p class="form-err" id="mErr"></p>',
      '<button class="btn ghost" data-close>Back</button><button class="btn" id="mGo">' + (resume ? 'Resume task' : 'Save new date') + '</button>');
    const dEl = q('#mDate', m.el), prev = q('#mPrev', m.el), err = q('#mErr', m.el);
    m.el.addEventListener('input', function () { err.style.display = 'none'; });
    function cFor(d) { return roundUpEven(Number(t.Counted_Days) + A.dayDiff(dueOf(t), d)); }
    function upd() { prev.innerHTML = dEl.value ? previewHtml(dEl.value, cFor(dEl.value)) : ''; }
    dEl.addEventListener('input', upd); upd();
    q('#mGo', m.el).addEventListener('click', function (e) {
      const reason = q('#mReason', m.el).value.trim();
      err.style.display = 'block';
      if (!dEl.value || dEl.value < today) { err.textContent = 'Choose a date from today onwards.'; return; }
      if (!resume && dEl.value === dueOf(t)) { err.textContent = 'That is the same as the current due date.'; return; }
      if (!resume && !reason) { err.textContent = 'Please give a reason.'; return; }
      err.style.display = 'none';
      if (resume) send(e.currentTarget, m, ctx, 'resumeTask', { task_id: t.Task_ID, new_due: dEl.value, comment: reason }, 'Task resumed');
      else send(e.currentTarget, m, ctx, 'adminChangeDue', { task_id: t.Task_ID, new_due: dEl.value, reason: reason }, 'Due date changed');
    });
  }

  function reassignDialog(t, ctx) {
    const today = A.todayStr(), staff = ((ctx.users && ctx.users.staff) || []).filter(function (n) { return n !== t.Owner; });
    const opts = '<option value="">Select the new owner</option>' + staff.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('');
    const m = A.modal('Reassign the task',
      '<p class="note">\u221210 is already recorded for ' + esc(t.Owner) + '. The task must go to a <b>different</b> person. The new owner\u2019s counted days start from today and the due date is fixed.</p>' +
      '<div class="field"><label>New owner</label><select id="mOwner">' + opts + '</select></div>' +
      '<div class="field"><label>New due date</label><input type="date" id="mDate" min="' + today + '"></div>' +
      '<div class="preview" id="mPrev"></div>' +
      '<div class="field"><label>Comment <span class="opt">(optional)</span></label><textarea id="mNote" maxlength="500"></textarea></div><p class="form-err" id="mErr"></p>',
      '<button class="btn ghost" data-close>Back</button><button class="btn" id="mGo">Reassign</button>');
    const dEl = q('#mDate', m.el), prev = q('#mPrev', m.el), err = q('#mErr', m.el);
    m.el.addEventListener('input', function () { err.style.display = 'none'; });
    function upd() { prev.innerHTML = dEl.value ? previewHtml(dEl.value, A.countedDays(today, dEl.value, 2)) : ''; }
    dEl.addEventListener('input', upd);
    q('#mGo', m.el).addEventListener('click', function (e) {
      const owner = q('#mOwner', m.el).value;
      err.style.display = 'block';
      if (!owner) { err.textContent = 'Choose the new owner.'; return; }
      if (!dEl.value || dEl.value < today) { err.textContent = 'Choose a due date from today onwards.'; return; }
      err.style.display = 'none';
      send(e.currentTarget, m, ctx, 'reassignTask', { task_id: t.Task_ID, new_owner: owner, new_due: dEl.value, comment: q('#mNote', m.el).value.trim() }, 'Task reassigned to ' + owner);
    });
  }

  function startWork(t, ctx, btn) {
    A.busy(btn, function () {
      return A.call('setStatus', { task_id: t.Task_ID, status: 'Work in progress' }).then(function () { A.toast('Marked as work in progress'); return ctx.reload(); });
    });
  }

  // ---------- click handling ----------
  function bind(root, ctx) {
    root.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const card = btn.closest('.ticket'), t = ctx.find(card.dataset.id);
      if (!t) return;
      const act = btn.dataset.act;
      if (act === 'accept') acceptDialog(t, ctx);
      else if (act === 'changedue') changeDueDialog(t, ctx);
      else if (act === 'complete') completeDialog(t, ctx);
      else if (act === 'hold') reasonDialog(t, ctx, 'hold');
      else if (act === 'cancel') reasonDialog(t, ctx, 'cancel');
      else if (act === 'start') startWork(t, ctx, btn);
      else if (act === 'approve') decideDialog(t, ctx, true);
      else if (act === 'reject') decideDialog(t, ctx, false);
      else if (act === 'resume') adminDateDialog(t, ctx, 'resume');
      else if (act === 'admindue') adminDateDialog(t, ctx, 'admindue');
      else if (act === 'reassign') reassignDialog(t, ctx);
      else if (act === 'activity') {
        const old = q('.activity', card);
        if (old) { old.remove(); return; }
        const box = document.createElement('div');
        box.className = 'activity';
        box.innerHTML = '<div class="hint">Loading...</div>';
        card.appendChild(box);
        loadLog(box, t.Task_ID);
      }
    });
  }

  // ---------- New task form ----------
  function openCreate(ctx) {
    const today = A.todayStr(), me = ctx.user.name, staff = ctx.users.staff || [];
    const ownerOpts = staff.map(function (n) { return '<option value="' + esc(n) + '"' + (n === me ? ' selected' : '') + '>' + esc(n) + (n === me ? ' (me)' : '') + '</option>'; }).join('');
    const m = A.modal('New task',
      '<div class="field"><label>Subject</label><input id="nSub" maxlength="150" placeholder="What needs to be done?"></div>' +
      '<div class="field"><label>Description <span class="opt">(optional)</span></label><textarea id="nDesc" maxlength="1000"></textarea></div>' +
      '<div class="row2"><div class="field"><label>Owner</label><select id="nOwner">' + ownerOpts + '</select></div>' +
      '<div class="field"><label>Due date</label><input type="date" id="nDue" min="' + today + '" value="' + A.addDays(today, 7) + '"></div></div>' +
      '<div class="row2"><div class="field"><label>Priority</label><select id="nPrio"><option value="P1">P1 (highest)</option><option value="P2">P2</option><option value="P3" selected>P3</option><option value="P4">P4 (lowest)</option></select></div>' +
      '<div class="field"><label>Weightage</label><select id="nWt"><option>Extreme</option><option>High</option><option selected>Medium</option><option>Low</option></select></div></div>' +
      '<div class="field"><label>Attachment link <span class="opt">(optional)</span></label><input id="nLink" placeholder="https://..."></div>' +
      '<div class="preview" id="nPrev"></div><p class="form-err" id="nErr"></p>',
      '<button class="btn ghost" data-close>Cancel</button><button class="btn" id="nGo">Create task</button>');
    const g = function (id) { return q('#' + id, m.el); };
    function upd() {
      const due = g('nDue').value;
      if (!due || due < today) { g('nPrev').innerHTML = 'Choose a due date from today onwards.'; return; }
      const c = A.countedDays(today, due, 2), w = A.scoreWindow(due, c), self = g('nOwner').value === me;
      g('nPrev').innerHTML = 'Counted days <b>' + c + '</b>. Score 100 by <b>' + A.fmtShort(w.s100) + '</b>, 50 by <b>' + A.fmtShort(w.s50) + '</b>' +
        (w.s0 !== w.s50 ? ', 0 by <b>' + A.fmtShort(w.s0) + '</b>' : '') + '. After that \u221210 and the task is reassigned.<br>' +
        (self ? 'A task you give yourself is accepted automatically.' : 'The owner gets an email and can accept the date, or change it once.');
    }
    ['nDue', 'nOwner'].forEach(function (id) { g(id).addEventListener('input', upd); });
    upd();
    g('nGo').addEventListener('click', function (e) {
      const err = g('nErr'), sub = g('nSub').value.trim(), due = g('nDue').value, link = g('nLink').value.trim();
      err.style.display = 'block';
      if (!sub) { err.textContent = 'Please enter a subject.'; return; }
      if (!due || due < today) { err.textContent = 'Choose a due date from today onwards.'; return; }
      if (link && !/^https?:\/\//i.test(link)) { err.textContent = 'The attachment link must start with http.'; return; }
      err.style.display = 'none';
      A.busy(e.currentTarget, function () {
        return A.call('createTask', {
          subject: sub, description: g('nDesc').value.trim(), attachment: link, owner: g('nOwner').value,
          priority: g('nPrio').value, weightage: g('nWt').value, due: due
        }).then(function (r) { m.close(); A.toast('Task ' + r.task_id + ' created'); return ctx.reload(); });
      });
    });
    g('nSub').focus();
  }

  window.Ticket = { html: html, bind: bind, openCreate: openCreate, isClosed: isClosed, dueOf: dueOf };
})();
