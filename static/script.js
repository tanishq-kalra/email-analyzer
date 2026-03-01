let globalEmails = [];

async function searchEmails() {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const keyword = document.getElementById('keyword').value;
    const limitValue = document.getElementById('limit').value; 
    
    const resultsDiv = document.getElementById('results');
    const loadingDiv = document.getElementById('loading');
    const statsBar = document.getElementById('stats-bar');
    const searchSpinner = document.querySelector('.search-spinner');

    if (!email || !password || !keyword) {
        alert("Please fill in email, password, and keyword fields!");
        return;
    }

    resultsDiv.innerHTML = "";
    loadingDiv.style.display = "flex";
    statsBar.style.display = "none";
    searchSpinner.style.display = "block";

    try {
        const response = await fetch('/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                email: email, 
                password: password, 
                keyword: keyword,
                limit: parseInt(limitValue)
            })
        });

        const data = await response.json();
        loadingDiv.style.display = "none";
        searchSpinner.style.display = "none";

        if (response.ok && data.status === "success") {
            globalEmails = data.emails; 
            
            // Update Stats
            document.getElementById('total-matches').innerText = data.count;
            updateSenderAnalytics(globalEmails);
            statsBar.style.display = "flex";
            
            if (globalEmails.length === 0) {
                 resultsDiv.innerHTML = `
                    <div class="empty-state">
                        <div class="empty-icon">📭</div>
                        <p>No emails found matching your keyword.</p>
                    </div>`;
                 return;
            }

            let html = "";
            globalEmails.forEach((mail, index) => {
                html += `
                    <div class="email-card" id="card-${index}">
                        <div class="card-header">
                            <span class="sender-name">${escapeHTML(mail.sender)}</span>
                            <h3 class="email-subject">${escapeHTML(mail.subject)}</h3>
                        </div>
                        
                        <div class="card-actions">
                            <button class="btn-small btn-success" onclick="summarizeEmail(${index}, this)">
                                ✨ Summarize
                            </button>
                            <button class="btn-small primary-btn" onclick="toggleReplyBox(${index})" style="margin:0; padding: 8px 12px; font-size: 13px;">
                                ↩️ Reply
                            </button>
                            <button class="btn-small btn-danger" onclick="deleteEmail(${index}, '${mail.id}')">
                                🗑️ Delete
                            </button>
                        </div>
                        
                        <div class="summary-output" style="display:none;"></div>
                        
                        <div class="reply-box" id="reply-box-${index}" style="display:none;">
                            <textarea id="reply-text-${index}" class="reply-textarea" placeholder="Type your reply here..."></textarea>
                            <button class="primary-btn btn-small" onclick="sendReply(${index})" style="width: max-content;">
                                Send Reply <div class="spinner search-spinner" id="reply-spinner-${index}" style="display:none; width:14px; height:14px; border-width:2px;"></div>
                            </button>
                            <div id="reply-status-${index}" class="status-msg"></div>
                        </div>

                        <div id="delete-status-${index}" class="status-msg"></div>
                    </div>
                `;
            });
            resultsDiv.innerHTML = html;
        } else {
            resultsDiv.innerHTML = `
                <div class="empty-state" style="color: var(--danger);">
                    <div class="empty-icon">⚠️</div>
                    <p>Error: ${data.message || 'Unknown error'}</p>
                </div>`;
        }
    } catch (error) {
        loadingDiv.style.display = "none";
        searchSpinner.style.display = "none";
        resultsDiv.innerHTML = `
            <div class="empty-state" style="color: var(--danger);">
                <div class="empty-icon">🔌</div>
                <p>Request failed. Is your Flask server running?</p>
            </div>`;
    }
}

function updateSenderAnalytics(emails) {
    const senderCounts = {};
    emails.forEach(mail => {
        // Extract just the name or email from "Name <email@dom.com>"
        let sender = mail.sender;
        if (sender.includes('<')) {
            sender = sender.split('<')[0].replace(/"/g, '').trim();
        }
        senderCounts[sender] = (senderCounts[sender] || 0) + 1;
    });

    const sortedSenders = Object.entries(senderCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);

    const listElement = document.getElementById('top-senders-list');
    listElement.innerHTML = sortedSenders.map(([name, count]) => 
        `<li><span class="sender-tag">${escapeHTML(name)} (${count})</span></li>`
    ).join('');
}

// Preserve existing summarize functionality, just update the layout slightly
async function summarizeEmail(index, button) {
    const card = document.getElementById(`card-${index}`);
    const outputDiv = card.querySelector('.summary-output');
    
    outputDiv.style.display = "block";
    outputDiv.innerHTML = `<div style="display:flex; align-items:center; gap:10px;">
        <div class="spinner search-spinner" style="border-top-color: var(--primary);"></div>
        <em>AI is reading the email...</em>
    </div>`;

    const emailText = globalEmails[index].body;

    try {
        const response = await fetch('/summarize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: emailText })
        });
        
        const data = await response.json();
        
        if (!response.ok || data.error) {
            outputDiv.innerHTML = `<span style="color: var(--danger);">AI Error: ${data.error || 'Unknown error'}</span>`;
        } else {
            outputDiv.innerHTML = `<strong>✨ AI Summary:</strong><br><br>${data.summary.replace(/\n/g, '<br>')}`;
        }
    } catch (error) {
        outputDiv.innerHTML = `<span style="color: var(--danger);">Error: ${error.message}</span>`;
    }
}

function toggleReplyBox(index) {
    const box = document.getElementById(`reply-box-${index}`);
    box.style.display = box.style.display === 'none' ? 'flex' : 'none';
}

async function sendReply(index) {
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const targetEmailData = globalEmails[index];
    const replyText = document.getElementById(`reply-text-${index}`).value;
    
    const statusDiv = document.getElementById(`reply-status-${index}`);
    const spinner = document.getElementById(`reply-spinner-${index}`);

    if (!replyText.trim()) {
        statusDiv.className = 'status-msg error';
        statusDiv.innerText = "Please enter a message to send.";
        return;
    }

    // Extract raw email address from target: "Name <email@address.com>" -> "email@address.com"
    let toEmail = targetEmailData.sender;
    const emailMatch = toEmail.match(/<([^>]+)>/);
    if (emailMatch) {
        toEmail = emailMatch[1];
    }

    spinner.style.display = "inline-block";
    statusDiv.innerText = "";

    try {
        const response = await fetch('/reply', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: email,
                password: password,
                to_email: toEmail,
                subject: targetEmailData.subject,
                body: replyText
            })
        });

        const data = await response.json();
        spinner.style.display = "none";

        if (response.ok && data.status === "success") {
            statusDiv.className = 'status-msg success';
            statusDiv.innerText = "✅ Reply sent successfully!";
            document.getElementById(`reply-text-${index}`).value = "";
            setTimeout(() => toggleReplyBox(index), 3000);
        } else {
            statusDiv.className = 'status-msg error';
            statusDiv.innerText = `❌ Error: ${data.message}`;
        }
    } catch (error) {
        spinner.style.display = "none";
        statusDiv.className = 'status-msg error';
        statusDiv.innerText = `❌ Request failed.`;
    }
}

async function deleteEmail(index, emailId) {
    if (!confirm("Are you sure you want to move this email to Trash?")) return;

    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const statusDiv = document.getElementById(`delete-status-${index}`);
    const card = document.getElementById(`card-${index}`);

    statusDiv.style.display = "block";
    statusDiv.className = 'status-msg';
    statusDiv.innerHTML = `<div style="display:flex; align-items:center; gap:8px;">
        <div class="spinner search-spinner" style="border-top-color: var(--danger);"></div>
        Moving to trash...
    </div>`;

    try {
        const response = await fetch('/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: email,
                password: password,
                email_id: emailId
            })
        });

        const data = await response.json();

        if (response.ok && data.status === "success") {
            card.style.opacity = '0.5';
            statusDiv.className = 'status-msg success';
            statusDiv.innerText = "✅ Moved to Trash";
            setTimeout(() => {
                card.style.display = 'none';
                // Decrease count
                const countSpan = document.getElementById('total-matches');
                countSpan.innerText = parseInt(countSpan.innerText) - 1;
            }, 1000);
        } else {
            statusDiv.className = 'status-msg error';
            statusDiv.innerText = `❌ Error: ${data.message}`;
        }
    } catch (error) {
        statusDiv.className = 'status-msg error';
        statusDiv.innerText = `❌ Request failed.`;
    }
}

function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}