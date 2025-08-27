// Show/hide sign in/out buttons so only one is visible at a time
function updateAuthButtons() {
  let token = null;
  try {
    token = gapi.client.getToken && gapi.client.getToken();
  } catch (e) {}
  if (token && token.access_token) {
    $('#menu-signout-btn').removeClass('d-none');
    $('#menu-signin-btn').addClass('d-none');
  } else {
    $('#menu-signout-btn').addClass('d-none');
    $('#menu-signin-btn').removeClass('d-none');
  }
}

// Settings modal logic
let calendarSettings = {};
function renderSettingsTable(calendars) {
    let html = '';
    const statusOptions = [
      { value: 'free', label: 'Free' },
      { value: 'booked', label: 'Booked' },
      { value: 'tentative', label: 'Tentative' },
      { value: 'conflict', label: 'Conflict' },
      { value: 'partial', label: 'Partial Conflict' }
    ];
    calendars.forEach(cal => {
      const settings = calendarSettings[cal.id] || {show:true,defaultStatus:'free'};
      html += `<tr>
        <td><input type="checkbox" class="settings-show" data-id="${cal.id}" ${settings.show ? 'checked' : ''}></td>
        <td>${cal.summary}</td>
        <td>
          <select class="form-select form-select-sm settings-default-status" data-id="${cal.id}">
            ${statusOptions.map(opt => `<option value="${opt.value}"${(settings.defaultStatus||'free')===opt.value?' selected':''}>${opt.label}</option>`).join('')}
          </select>
        </td>
      </tr>`;
    });
    $('#settings-calendar-table tbody').html(html);
    // Set weeks-to-show and weeks-to-scroll inputs
    const weeksToShow = parseInt(localStorage.getItem('weeks_to_show') || '9', 10);
    const weeksToScroll = parseInt(localStorage.getItem('weeks_to_scroll') || '4', 10);
    $('#settings-weeks-to-show').val(weeksToShow);
    $('#settings-weeks-to-scroll').val(weeksToScroll);

    // Handle default status dropdown changes
    $('.settings-default-status').off('change').on('change', function() {
      const id = $(this).data('id');
      calendarSettings[id] = calendarSettings[id] || {show:true};
      calendarSettings[id].defaultStatus = $(this).val();
      localStorage.setItem('calendar_settings', JSON.stringify(calendarSettings));
    });
  }

$(document).on('click', '#menu-settings-btn', async function() {
    let token = gapi.client.getToken && gapi.client.getToken();
    if (!token || !token.access_token) {
      $('#settings-calendar-table tbody').html('<tr><td colspan="8" class="text-center text-danger">You must <b>sign in with Google</b> to view and manage your calendars.</td></tr>');
      return;
    }
    let calendars = [];
    let error = null;
    try {
      const resp = await gapi.client.calendar.calendarList.list();
      calendars = resp.result.items || [];
    } catch (e) {
      error = e;
    }
    window._calendarList = calendars;
    calendarSettings = JSON.parse(localStorage.getItem('calendar_settings') || '{}');
    let changed = false;
    calendars.forEach(cal => {
      if (!calendarSettings[cal.id]) {
        calendarSettings[cal.id] = {show:true,free:true,booked:false,tentative:false,conflict:false,partial:false,defaultStatus:'free'};
        changed = true;
      }
    });
    if (changed) localStorage.setItem('calendar_settings', JSON.stringify(calendarSettings));
    renderSettingsTable(calendars);
    const modal = new bootstrap.Modal(document.getElementById('settingsModal'));
    modal.show();
    if (!calendars.length) {
      $('#settings-calendar-table tbody').html('<tr><td colspan="8" class="text-center text-danger">No calendars found. Please make sure you are signed in and have granted access to your Google Calendar.</td></tr>');
    }
  });


// Handle weeks-to-show and weeks-to-scroll changes
$(document).on('change', '#settings-weeks-to-show', function() {
  let val = parseInt($(this).val(), 10);
  if (isNaN(val) || val < 1) val = 1;
  if (val > 52) val = 52;
  localStorage.setItem('weeks_to_show', val);
  listUpcomingEvents(true);
});
$(document).on('change', '#settings-weeks-to-scroll', function() {
  let val = parseInt($(this).val(), 10);
  if (isNaN(val) || val < 1) val = 1;
  if (val > 26) val = 26;
  localStorage.setItem('weeks_to_scroll', val);
});


// Handle settings changes
$(document).on('change', '.settings-show', function() {
  const id = $(this).data('id');
  calendarSettings[id] = calendarSettings[id] || {show:true,free:true,booked:false,tentative:false,conflict:false,partial:false};
  calendarSettings[id].show = this.checked;
  localStorage.setItem('calendar_settings', JSON.stringify(calendarSettings));
});

  function renderCalendarList(calendars) {
    // calendars: [{id, summary, checked}]
    let html = '';
    if (!calendars || !calendars.length) {
      html = '<div class="text-muted small">No calendars found.</div>';
    } else {
      calendars.forEach(cal => {
        html += `<div class="form-check">
          <input class="form-check-input cal-toggle" type="checkbox" value="${cal.id}" id="cal-${cal.id}" ${cal.checked ? 'checked' : ''}>
          <label class="form-check-label" for="cal-${cal.id}">${cal.summary}</label>
        </div>`;
      });
    }
    $('#calendar-list').html(html);
  }
  // Fetch all user calendars and update menu
  async function fetchAndRenderCalendars() {
    try {
      const resp = await gapi.client.calendar.calendarList.list();
      let calendars = resp.result.items || [];
      // Load enabled/disabled state from localStorage
      let enabled = JSON.parse(localStorage.getItem('enabled_calendars') || '{}');
      calendars = calendars.map(cal => ({
        id: cal.id,
        summary: cal.summary,
        checked: enabled[cal.id] !== false // default to enabled
      }));
      renderCalendarList(calendars);
    } catch (e) {
      renderCalendarList([]);
    }
  }

  // Listen for calendar checkbox changes
  $(document).on('change', '.cal-toggle', function() {
    let enabled = JSON.parse(localStorage.getItem('enabled_calendars') || '{}');
    enabled[$(this).val()] = this.checked;
    localStorage.setItem('enabled_calendars', JSON.stringify(enabled));
    listUpcomingEvents(true);
  });

function renderCategoryList(categories) {
  // categories: [{id, label, color, checked}]
  let html = '';
  if (!categories || !categories.length) {
    html = '<div class="text-muted small">No categories defined.</div>';
  } else {
    categories.forEach(cat => {
      html += `<div class="form-check">
        <input class="form-check-input" type="checkbox" value="${cat.id}" id="cat-${cat.id}" ${cat.checked ? 'checked' : ''}>
        <label class="form-check-label" for="cat-${cat.id}" style="color:${cat.color}">${cat.label}</label>
      </div>`;
    });
  }
  $('#category-list').html(html);
}

let tokenClient;
let gapiInited = false;
let gisInited = false;

function gapiLoaded() {
  gapi.load('client', initializeGapiClient);
}

async function initializeGapiClient() {
  await gapi.client.init({
    apiKey: API_KEY,
    discoveryDocs: [DISCOVERY_DOC],
  });
  gapiInited = true;
}

function gisLoaded() {
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    prompt: 'consent',
    callback: '',
  });
  gisInited = true;
}

function handleAuthClick() {
  tokenClient.callback = async (resp) => {
    if (resp.error) throw resp;
    localStorage.setItem('gcal_token', JSON.stringify(gapi.client.getToken()));
    $('#signin-btn').addClass('d-none');
    $('#signout-btn').removeClass('d-none');
    console.log('Google login successful. Token:', gapi.client.getToken());
    await listUpcomingEvents();
    $(document).trigger('gcal-signin');
  };
  // Always force consent to ensure new scopes are granted
  tokenClient.requestAccessToken({prompt: 'consent'});
}

function handleSignoutClick() {
  const token = gapi.client.getToken();
  if (token && token.access_token) {
    google.accounts.oauth2.revoke(token.access_token);
  }
  gapi.client.setToken('');
  localStorage.clear();
  $('#user-avatar, #menu-avatar').attr('src', 'https://www.gravatar.com/avatar/?d=mp');
  $('#signin-btn').removeClass('d-none');
  $('#signout-btn').addClass('d-none');
  $('#calendar').html('');
  showProfileMenu(null);
  $(document).trigger('gcal-signout');
}


// Helper: get first day of month (0=Sun)
function getFirstDayOfMonth(year, month) {
  return new Date(year, month, 1).getDay();
}

// Helper: get days in month
function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

// Helper: format yyyy-mm-dd
function formatDate(date) {
  return date.toISOString().split('T')[0];
}

// Calendar navigation state
let calendarStartDate = null; // The first day to show

function getWeeksToShow() {
  return parseInt(localStorage.getItem('weeks_to_show') || '9', 10);
}
function getWeeksToScroll() {
  return parseInt(localStorage.getItem('weeks_to_scroll') || '4', 10);
}

function getStartOfWeek(date) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0,0,0,0);
  return d;
}

// Returns the Sunday of the week before the week containing 'date'
function getPreviousWeekStart(date) {
  const thisWeekStart = getStartOfWeek(date);
  thisWeekStart.setDate(thisWeekStart.getDate() - 7);
  return thisWeekStart;
}

function renderCalendar(events) {
  console.log('renderCalendar called with ' + (events ? events.length : 0) + ' events:');
  calendarSettings = JSON.parse(localStorage.getItem('calendar_settings') || '{}');
  const enabledCalendars = Object.keys(calendarSettings).filter(id => calendarSettings[id].show);
  // Filter out events with #PetCalIgnore
  const filteredEvents = events.filter(ev => {
    const desc = (ev.description || '');
    if (desc.includes('#PetCalIgnore')) {
      return false;
    }
    const calId = ev.organizer?.email || ev.calendarId || ev.id;
    const enabled = enabledCalendars.includes(calId);
    if (!enabled) {
    }
    return enabled;
  });
  console.log('Events after filtering: ' + filteredEvents.length + "/" + events.length );

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weeksToShow = getWeeksToShow();
  if (!calendarStartDate) {
    calendarStartDate = getPreviousWeekStart(today);
  }

  // Map events by date, expanding multi-day events to all days they overlap
  const eventsByDate = {};
  filteredEvents.forEach(ev => {
    let startDate, endDate;
    if (ev.start.date && ev.end.date) {
      // All-day, multi-day event: end.date is exclusive per Google spec
      startDate = new Date(ev.start.date);
      endDate = new Date(ev.end.date);
      endDate.setDate(endDate.getDate() - 1); // make inclusive
    } else if (ev.start.dateTime && ev.end.dateTime) {
      startDate = new Date(ev.start.dateTime);
      endDate = new Date(ev.end.dateTime);
    } else {
      // fallback: treat as single day
      startDate = endDate = new Date(ev.start.date || ev.start.dateTime);
    }
    // Add event to every day it overlaps
    let cur = new Date(startDate);
    while (cur <= endDate) {
      const dateStr = formatDate(cur);
      if (!eventsByDate[dateStr]) eventsByDate[dateStr] = [];
      eventsByDate[dateStr].push(ev);
      cur.setDate(cur.getDate() + 1);
    }
  });

  // Build calendar grid for N weeks
  let html = '<table class="table table-bordered text-center"><thead><tr>';
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  for (let d of days) html += `<th>${d}</th>`;
  html += '</tr></thead><tbody>';
  const statusOrder = ['booked', 'tentative', 'conflict', 'partial', 'free'];
  const statusTagMap = {
    'booked': '#PetCalBooked',
    'tentative': '#PetCalTentative',
    'conflict': '#PetCalConflict',
    'partial': '#PetCalPartialConflict',
    'free': '#PetCalFree',
    'ignore': '#PetCalIgnore'
  };
  let weekStart = new Date(calendarStartDate);
  for (let w = 0; w < weeksToShow; w++) {
    html += '<tr>';
    for (let d = 0; d < 7; d++) {
      const dateObj = new Date(weekStart);
      dateObj.setDate(weekStart.getDate() + d);
      const dateStr = formatDate(dateObj);
      let cellStatus = 'free';
      let cellClass = 'status-free';
      let cellContent = `<div>${dateObj.getDate()}</div>`;
      const isPast = dateObj < today;
      const isFuture = dateObj > today;
      const isToday = dateObj.getTime() === today.getTime();
      if (eventsByDate[dateStr]) {
        // Determine status for the day based on event hashtags (highest priority wins)
        let found = false;
        for (let status of statusOrder) {
          if (eventsByDate[dateStr].some(ev => (ev.description||'').includes(statusTagMap[status]))) {
            cellStatus = status;
            found = true;
            break;
          }
        }
        if (!found) {
          // Use the default status for the first event's calendar, or 'free'
          const firstEvent = eventsByDate[dateStr][0];
          const calId = firstEvent.organizer?.email || firstEvent.calendarId || firstEvent.id;
          const calSettings = calendarSettings[calId] || {};
          cellStatus = calSettings.defaultStatus || 'free';
        }
        cellClass = `calendar-day status-${cellStatus}` + (isPast ? ' past' : '');
        if (isToday) cellClass += ' calendar-today';
        cellContent += `<div class='small event-count' data-date='${dateStr}' style='cursor:pointer;text-decoration:underline;'>${eventsByDate[dateStr].length} event(s)</div>`;
      } else if (isPast) {
        cellClass = 'calendar-day past' + (isToday ? ' calendar-today' : '');
      } else if (isFuture) {
        cellClass = 'calendar-day' + (isToday ? ' calendar-today' : '');
      } else if (isToday) {
        cellClass = 'calendar-day calendar-today';
      }
      html += `<td class='${cellClass}'>${cellContent}</td>`;
    }
    html += '</tr>';
    weekStart.setDate(weekStart.getDate() + 7);
  }
  html += '</tbody></table>';
  $('#calendar').html(html);

  const endDate = new Date(calendarStartDate);
  endDate.setDate(endDate.getDate() + weeksToShow * 7 - 1);
  const label = `${calendarStartDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`;
  $('#calendar-range-label').text(label);

  // Click handler for event count
  $('.event-count').on('click', function(e) {
    const date = $(this).data('date');
    const dayEvents = eventsByDate[date] || [];
    let details = '';
    const statusMap = [
      { id: 'free', label: 'Free', tag: '#PetCalFree' },
      { id: 'booked', label: 'Booked', tag: '#PetCalBooked' },
      { id: 'tentative', label: 'Tentative', tag: '#PetCalTentative' },
      { id: 'conflict', label: 'Conflict', tag: '#PetCalConflict' },
      { id: 'partial', label: 'Partial Conflict', tag: '#PetCalPartialConflict' },
      { id: 'ignore', label: 'Ignore (hide)', tag: '#PetCalIgnore' }
    ];
    dayEvents.forEach((ev, idx) => {
      const calId = ev.organizer?.email || ev.calendarId || ev.id;
      const calName = (window._calendarList || []).find(c => c.id === calId)?.summary || calId;
      details += `<div class='mb-2 event-detail-block' data-idx='${idx}'>
        <div class='fw-bold'>${ev.summary || '(No Title)'}</div>
        <div class='small text-muted'>${ev.start.dateTime ? ev.start.dateTime : ev.start.date} - ${ev.end.dateTime ? ev.end.dateTime : ev.end.date}</div>
        <div class='small text-muted'>Calendar: ${calName}</div>
        <div>${ev.description ? ev.description.replace(/\n/g, '<br>') : ''}</div>
        <div class='mt-2' id='event-status-controls-${idx}'></div>
        <div class='mt-2 text-end'><button class='btn btn-primary btn-sm event-status-save' data-idx='${idx}'>Save</button></div>
      </div><hr>`;
    });
    if (!details) details = '<div class="text-muted">No details.</div>';
    $('#event-details-date').text(date);
    $('#event-details-body').html(details);
    $('#event-details-controls').show();
    const modal = new bootstrap.Modal(document.getElementById('eventDetailsModal'));
    modal.show();

    // Render status radio buttons for each event
    dayEvents.forEach((ev, idx) => {
      let checkedIdx = -1;
      statusMap.forEach((st, i) => {
        if ((ev.description || '').includes(st.tag)) checkedIdx = i;
      });
      let html = '';
      statusMap.forEach((st, i) => {
        const checked = (i === checkedIdx) ? 'checked' : '';
        html += `<label class='me-2'><input type='radio' name='event-status-radio-${idx}' class='event-status-toggle' data-idx='${idx}' data-tag='${st.tag}' ${checked}> ${st.label}</label>`;
      });
      $(`#event-status-controls-${idx}`).html(html);
    });

    // Only one radio can be checked at a time
    $('.event-status-toggle').off('change').on('change', function() {
      const idx = $(this).data('idx');
      const tag = $(this).data('tag');
      let ev = dayEvents[idx];
      let desc = ev.description || '';
      // Remove all status hashtags
      desc = desc.replace(/#PetCalFree|#PetCalBooked|#PetCalTentative|#PetCalConflict|#PetCalPartialConflict/g, '').replace(/\n\n+/g, '\n').trim();
      // Add selected hashtag
      if (this.checked) {
        desc = desc.trim() + (desc.trim() ? '\n' : '') + tag;
      }
      ev.description = desc;
      // Update description display
      $(`.event-detail-block[data-idx='${idx}'] div`).eq(3).html(ev.description.replace(/\n/g, '<br>'));
    });

    // Save button handler
    $('.event-status-save').off('click').on('click', async function() {
      const idx = $(this).data('idx');
      let ev = dayEvents[idx];
      // Save the description to Google Calendar
      try {
        await gapi.client.calendar.events.patch({
          calendarId: ev.organizer?.email || ev.calendarId || 'primary',
          eventId: ev.id,
          resource: { description: ev.description }
        });
        $(this).removeClass('btn-primary').addClass('btn-success').text('Saved!');
        setTimeout(() => {
          $(this).removeClass('btn-success').addClass('btn-primary').text('Save');
        }, 1500);
      } catch (e) {
        alert('Failed to save event.');
      }
    });
  });
}
// Calendar navigation handlers
$(document).on('click', '#calendar-back-btn', function() {
  const weeksToScroll = getWeeksToScroll();
  if (!calendarStartDate) return;
  calendarStartDate.setDate(calendarStartDate.getDate() - weeksToScroll * 7);
  listUpcomingEvents(false);
});
$(document).on('click', '#calendar-forward-btn', function() {
  const weeksToScroll = getWeeksToScroll();
  if (!calendarStartDate) return;
  calendarStartDate.setDate(calendarStartDate.getDate() + weeksToScroll * 7);
  listUpcomingEvents(false);
});
// Reset calendarStartDate when settings modal is opened or weeks-to-show changes
$(document).on('click', '#menu-settings-btn', function() {
  calendarStartDate = null;
});
$(document).on('change', '#settings-weeks-to-show', function() {
  calendarStartDate = null;
});

  // Click handler for event count
  $('.event-count').on('click', function(e) {
    const date = $(this).data('date');
    const events = eventsByDate[date] || [];
    let details = '';
    events.forEach((ev, idx) => {
      const calId = ev.organizer?.email || ev.calendarId || ev.id;
      const calName = (window._calendarList || []).find(c => c.id === calId)?.summary || calId;
      details += `<div class='mb-2 event-detail-block' data-idx='${idx}'>
        <div class='fw-bold'>${ev.summary || '(No Title)'}</div>
        <div class='small text-muted'>${ev.start.dateTime ? ev.start.dateTime : ev.start.date} - ${ev.end.dateTime ? ev.end.dateTime : ev.end.date}</div>
        <div class='small text-muted'>Calendar: ${calName}</div>
        <div>${ev.description ? ev.description.replace(/\n/g, '<br>') : ''}</div>
        <div class='mt-2' id='event-status-controls-${idx}'></div>
        <div class='mt-2 text-end'><button class='btn btn-primary btn-sm event-status-save' data-idx='${idx}'>Save</button></div>
      </div><hr>`;
    });
    if (!details) details = '<div class="text-muted">No details.</div>';
    $('#event-details-date').text(date);
    $('#event-details-body').html(details);
    $('#event-details-controls').show();
    const modal = new bootstrap.Modal(document.getElementById('eventDetailsModal'));
    modal.show();

    // Render status radios for each event, pre-populate from hashtag or calendar default
    events.forEach((ev, idx) => {
      const statusMap = [
        {id:'free', label:'Free', tag:'#PetCalFree'},
        {id:'booked', label:'Booked', tag:'#PetCalBooked'},
        {id:'tentative', label:'Tentative', tag:'#PetCalTentative'},
        {id:'conflict', label:'Conflict', tag:'#PetCalConflict'},
        {id:'partial', label:'Partial Conflict', tag:'#PetCalPartialConflict'}
      ];
      let desc = ev.description || '';
      // Find hashtag in description
      let checkedIdx = statusMap.findIndex(st => desc.includes(st.tag));
      if (checkedIdx === -1) {
        // Use calendar default if no hashtag
        const calId = ev.organizer?.email || ev.calendarId || ev.id;
        const calSettings = calendarSettings[calId] || {};
        checkedIdx = statusMap.findIndex(st => calSettings[st.id]);
      }
      let html = '';
      statusMap.forEach((st, i) => {
        const checked = (i === checkedIdx) ? 'checked' : '';
        html += `<label class='me-2'><input type='radio' name='event-status-radio-${idx}' class='event-status-toggle' data-idx='${idx}' data-tag='${st.tag}' ${checked}> ${st.label}</label>`;
      });
      $(`#event-status-controls-${idx}`).html(html);
    });

    // Only one radio can be checked at a time
    $('.event-status-toggle').off('change').on('change', function() {
      const idx = $(this).data('idx');
      const tag = $(this).data('tag');
      let ev = events[idx];
      let desc = ev.description || '';
      // Remove all status hashtags
      desc = desc.replace(/#PetCalFree|#PetCalBooked|#PetCalTentative|#PetCalConflict|#PetCalPartialConflict/g, '').replace(/\n\n+/g, '\n').trim();
      // Add selected hashtag
      if (this.checked) {
        desc = desc.trim() + (desc.trim() ? '\n' : '') + tag;
      }
      ev.description = desc;
      // Update description display
      $(`.event-detail-block[data-idx='${idx}'] div`).eq(3).html(ev.description.replace(/\n/g, '<br>'));
    });

    // Save button handler
    $('.event-status-save').off('click').on('click', async function() {
      const idx = $(this).data('idx');
      let ev = events[idx];
      // Save the description to Google Calendar
      try {
        await gapi.client.calendar.events.patch({
          calendarId: ev.organizer?.email || ev.calendarId || 'primary',
          eventId: ev.id,
          resource: { description: ev.description }
        });
        $(this).removeClass('btn-primary').addClass('btn-success').text('Saved!');
        setTimeout(() => {
          $(this).removeClass('btn-success').addClass('btn-primary').text('Save');
        }, 1500);
      } catch (e) {
        alert('Failed to save event.');
      }
    });
  });


function waitForGapiAndGetProfile() {
  if (gapiInited) {
    console.log("Gap initialized")
    getGoogleProfile().then(profile => showProfileMenu(profile));
  } else {
    console.log("Waiting for gapi...")
    setTimeout(waitForGapiAndGetProfile, 1000);
  }
}

async function listUpcomingEvents(forceRefresh = false) {
  // Check for valid token before loading events
  let token = gapi.client.getToken && gapi.client.getToken();
  if (!token || !token.access_token) {
    $('#calendar').html('<div class="alert alert-info">Sign in to view your calendar events.</div>');
    return;
  }
  // Calculate the visible date range based on calendarStartDate and weeksToShow
  const weeksToShow = getWeeksToShow ? getWeeksToShow() : 1;
  let startDate = calendarStartDate;
  if (!startDate) {
    // fallback to today if not set
    const now = new Date();
    startDate = getPreviousWeekStart ? getPreviousWeekStart(new Date(now.getFullYear(), now.getMonth(), now.getDate())) : now;
  }
  const timeMin = new Date(startDate);
  const timeMax = new Date(startDate);
  timeMax.setDate(timeMax.getDate() + (weeksToShow * 7) - 1);
  timeMin.setHours(0,0,0,0);
  timeMax.setHours(23,59,59,999);
  const timeMinISO = timeMin.toISOString();
  const timeMaxISO = timeMax.toISOString();
  let events = [];

  // Remove all event caching logic
  try {
    const resp = await gapi.client.calendar.events.list({
      calendarId: 'primary',
      timeMin: timeMinISO,
      timeMax: timeMaxISO,
      showDeleted: false,
      singleEvents: true,
      orderBy: 'startTime',
      maxResults: 2500
    });
    events = resp.result.items || [];
    renderCalendar(events);
    $('#refresh-btn').removeClass('d-none');
  } catch (e) {
    $('#calendar').html('<div class="alert alert-danger">Failed to load events.</div>');
  }
}

const openConnectApi = 'https://openidconnect.googleapis.com/v1/userinfo';

// Make getGoogleProfile globally accessible
async function getGoogleProfile() {
  console.log('Getting Google Profile (direct fetch)');
  try {
    const token = gapi.client.getToken && gapi.client.getToken();
    if (!token || !token.access_token) {
      throw new Error('No access token available');
    }
    const resp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { 'Authorization': 'Bearer ' + token.access_token }
    });
    if (!resp.ok) {
      throw new Error('Profile fetch failed: ' + resp.status);
    }
    const data = await resp.json();
    return data;
  } catch (e) {
    console.error('getGoogleProfile error:', e);
    return null;
  } finally {
    console.log('getGoogleProfile completed');
  }
}

function showProfileMenu(profile) {
  if (profile) {
    $('#user-avatar, #menu-avatar').attr('src', profile.picture || 'https://www.gravatar.com/avatar/?d=mp');
    $('#menu-name').text(profile.name || '');
    $('#menu-email').text(profile.email || '');
    $('#profile-section').removeClass('d-none');
    $('#signin-section').addClass('d-none');
    $('#menu-signout-btn').removeClass('d-none');
  } else {
    $('#user-avatar, #menu-avatar').attr('src', 'https://www.gravatar.com/avatar/?d=mp');
    $('#profile-section').addClass('d-none');
    $('#signin-section').removeClass('d-none');
    $('#menu-signout-btn').addClass('d-none');
    $('#menu-name').text('');
    $('#menu-email').text('');
  }
  $('#calendar-list-collapse').removeClass('show');
  $('#category-list-collapse').removeClass('show');
}

function afterSignInOrRestore() {
  updateAuthButtons && updateAuthButtons();
  fetchAndRenderCalendars && fetchAndRenderCalendars();
  listUpcomingEvents && listUpcomingEvents();
}

setTimeout(() => {
  console.log('gapiInited:', gapiInited);
  try {
    console.log('gapi.client.getToken:', gapi.client.getToken && gapi.client.getToken());
  } catch (e) {
    console.log('gapi.client.getToken error:', e);
  }
  console.log('localStorage.gcal_token:', localStorage.getItem('gcal_token'));
}, 2000);
$(function() {
  console.log('jQuery is ready');
  const token = localStorage.getItem('gcal_token');
  function handleSignedInUI() {
    updateAuthButtons();
    listUpcomingEvents();
    fetchAndRenderCalendars && fetchAndRenderCalendars();
  }
  if (token) {
    try {
      waitForGapiAndGetProfile();
      getGoogleProfile().then(profile => {
        showProfileMenu(profile);
        handleSignedInUI();
      }).catch(e => {
        console.warn('Profile fetch failed, but token is present. Proceeding as signed in.');
        showProfileMenu(null);
        handleSignedInUI();
      });
    } catch (e) {
      showProfileMenu(null);
      updateAuthButtons();
    }
  } else {
    $('#calendar').html('<div class="alert alert-info">Sign in to view your calendar events.</div>');
    showProfileMenu(null);
    updateAuthButtons();
  }

  gapiLoaded();
  $('#menu-signin-btn').on('click', handleAuthClick);
  $('#menu-signout-btn').on('click', handleSignoutClick);

  // Wait for gapi to be initialized before running any gapi.client-dependent logic
  function afterGapiInited(fn) {
    if (gapiInited) {
      fn();
    } else {
      setTimeout(() => afterGapiInited(fn), 100);
    }
  }


  // Always run after gapi is ready
  afterGapiInited(updateAuthButtons);
  $(document).on('gcal-signin gcal-signout', () => afterGapiInited(updateAuthButtons));

  const savedToken = localStorage.getItem('gcal_token');
  let triedSilent = false;

  function trySilentAuth() {
    if (!tokenClient) {
      setTimeout(trySilentAuth, 500); // Wait for GIS to load
      return;
    }
    tokenClient.callback = async (resp) => {
      if (resp && resp.access_token) {
        localStorage.setItem('gcal_token', JSON.stringify(gapi.client.getToken()));
        $('#signin-btn').addClass('d-none');
        $('#signout-btn').removeClass('d-none');
        const profile = await getGoogleProfile();
        showProfileMenu(profile);
        await fetchAndRenderCalendars();
        console.log('Google login (silent) successful. Token:', gapi.client.getToken());
        await listUpcomingEvents(true);
      } else {
        $('#signin-btn').removeClass('d-none');
        $('#signout-btn').addClass('d-none');
        showProfileMenu(null);
        renderCalendarList([]);
        renderCategoryList([]);
      }
    };
    tokenClient.requestAccessToken({prompt: 'none'});
  }

  // Refresh button handler
  $('#menu-refresh-btn').on('click', function() {
    listUpcomingEvents(true);
  });

  if (savedToken) {
    try {
      gapi.client.setToken(JSON.parse(savedToken));
      // check if token is valid
      gapi.client.calendar.events.list({
        calendarId: 'primary',
        maxResults: 1
      }).then(async () => {
        $('#signin-btn').addClass('d-none');
        $('#signout-btn').removeClass('d-none');
        const profile = await getGoogleProfile();
        showProfileMenu(profile);
        await fetchAndRenderCalendars();
        console.log('Google login restored from localStorage. Token:', gapi.client.getToken());
        listUpcomingEvents();
      }, () => {
        // Token invalid, try silent auth
        trySilentAuth();
      });
    } catch (e) {
      localStorage.removeItem('gcal_token');
      trySilentAuth();
    }
  } else {
    trySilentAuth();
  }
});
