from flask import Flask, render_template, request, jsonify
import imaplib
import email
from email.header import decode_header
import google.generativeai as genai
import smtplib
from email.message import EmailMessage
import os
from dotenv import load_dotenv

# Use absolute path to ensure .env is found regardless of where the app is run from
basedir = os.path.abspath(os.path.dirname(__file__))
load_dotenv(os.path.join(basedir, '.env'))

app = Flask(__name__)

# --- CONFIGURATION ---
# Get your Gemini API key from: https://aistudio.google.com/
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if not GEMINI_API_KEY:
    print("WARNING: GEMINI_API_KEY environment variable not found. Summarization will fail.")

genai.configure(api_key=GEMINI_API_KEY)

# Using gemini-1.5-flash as it is currently the most stable widely available version
model = genai.GenerativeModel('gemini-2.5-flash')

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/search', methods=['POST'])
def search_emails():
    data = request.json
    if not data:
        return jsonify({"status": "error", "message": "No JSON data provided"}), 400
        
    email_address = data.get('email')
    password = data.get('password') # Use Gmail App Password
    keyword = data.get('keyword')
    limit = data.get('limit', 10) # Get the limit from frontend, default to 10

    if not email_address or not password or not keyword:
         return jsonify({"status": "error", "message": "Missing email, password, or keyword"}), 400

    try:
        # Connect to Gmail IMAP
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(email_address, password)
        mail.select("inbox")

        # Search for keyword in the body of emails
        status, messages = mail.search(None, f'BODY "{keyword}"')
        if status != 'OK':
             return jsonify({"status": "error", "message": "Failed to search emails"}), 500
             
        email_ids = messages[0].split()
        
        # --- APPLY LIMIT LOGIC ---
        # If limit is 0, we fetch all. Otherwise, we slice the list.
        if limit != 0 and len(email_ids) > limit:
            email_ids = email_ids[-limit:]
            
        # Reverse so newest emails are processed first
        email_ids.reverse()
        
        results = []
        for e_id in email_ids:
            res, msg_data = mail.fetch(e_id, '(RFC822)')
            for response_part in msg_data:
                if isinstance(response_part, tuple):
                    msg = email.message_from_bytes(response_part[1])
                    subject, encoding = decode_header(msg["Subject"])[0]
                    if isinstance(subject, bytes) and encoding:
                        subject = subject.decode(encoding)
                    elif isinstance(subject, bytes):
                        subject = subject.decode('utf-8', errors='ignore')
                    
                    sender = msg.get("From", "Unknown Sender")
                    
                    # Extract Email Body
                    body = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            if part.get_content_type() == "text/plain":
                                body = part.get_payload(decode=True).decode(errors='ignore')
                                break
                    else:
                        body = msg.get_payload(decode=True).decode(errors='ignore')

                    results.append({
                        "subject": str(subject),
                        "sender": str(sender),
                        "id": e_id.decode(),
                        "body": body[:2000] # Limit text sent to AI for speed
                    })
        
        mail.logout()
        return jsonify({"status": "success", "count": len(email_ids), "emails": results})
    except imaplib.IMAP4.error as e:
        return jsonify({"status": "error", "message": f"IMAP Error (Check credentials): {str(e)}"}), 401
    except Exception as e:
        return jsonify({"status": "error", "message": f"Server Error: {str(e)}"}), 500

@app.route('/summarize', methods=['POST'])
def summarize():
    data = request.json
    text = data.get('text')
    if not text:
        return jsonify({"error": "No text provided for summarization"}), 400
        
    try:
        prompt = f"Summarize this email concisely in 3 bullet points:\n\n{text}"
        response = model.generate_content(prompt)
        return jsonify({"summary": response.text})
    except Exception as e:
        return jsonify({"error": f"AI Summarization failed: {str(e)}"}), 500

@app.route('/reply', methods=['POST'])
def reply():
    data = request.json
    email_address = data.get('email')
    password = data.get('password')
    to_email = data.get('to_email')
    subject = data.get('subject')
    body = data.get('body')

    if not all([email_address, password, to_email, subject, body]):
        return jsonify({"status": "error", "message": "Missing required fields for reply"}), 400

    try:
        msg = EmailMessage()
        msg.set_content(body)
        msg['Subject'] = f"Re: {subject}"
        msg['From'] = email_address
        msg['To'] = to_email

        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
            server.login(email_address, password)
            server.send_message(msg)

        return jsonify({"status": "success", "message": "Reply sent successfully"})
    except smtplib.SMTPAuthenticationError:
        return jsonify({"status": "error", "message": "SMTP Authentication failed. Check your App Password."}), 401
    except Exception as e:
        return jsonify({"status": "error", "message": f"Failed to send reply: {str(e)}"}), 500

@app.route('/delete', methods=['POST'])
def delete_email():
    data = request.json
    email_address = data.get('email')
    password = data.get('password')
    email_id = data.get('email_id')

    if not all([email_address, password, email_id]):
         return jsonify({"status": "error", "message": "Missing email, password, or email_id"}), 400

    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(email_address, password)
        mail.select("inbox")

        # Move to Trash (Gmail specific label)
        mail.store(email_id.encode(), '+X-GM-LABELS', '\\Trash')
        
        # Expunge is not strictly necessary for +X-GM-LABELS \Trash, 
        # but good practice if using \Deleted flag. Since we use \Trash, it moves it.
        # Ensure changes are saved
        mail.close()
        mail.logout()

        return jsonify({"status": "success", "message": "Email moved to Trash"})
    except imaplib.IMAP4.error as e:
        return jsonify({"status": "error", "message": f"IMAP Error: {str(e)}"}), 401
    except Exception as e:
        return jsonify({"status": "error", "message": f"Failed to delete email: {str(e)}"}), 500


if __name__ == '__main__':
    # Running on 5001 in case 5000 is busy
    app.run(debug=True, port=5001)