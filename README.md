# Email Analyzer Dashboard

A professional, full-featured web dashboard built to fetch, analyze, and manage your emails. Features a beautiful modern Glassmorphism UI.

## Features
- **AI Summarization**: Get quick 3-bullet-point summaries of your emails using Google's Gemini AI.
- **IMAP Search**: Securely connect to your Gmail inbox and search for specific keywords across your latest emails.
- **SMTP Reply**: Reply directly to emails from the dashboard using an inline dynamic reply box.
- **Delete to Trash**: Easily organize your inbox by moving unwanted emails directly to your Gmail Trash.
- **Sender Analytics**: Automatically calculates and displays your top senders and total match count.

## Technologies Used
- Flask
- Gemini AI
- Tailwind CSS

## Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/email-analyzer.git
   cd email-analyzer
   ```

2. **Set up a Python Virtual Environment (Optional but recommended):**
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On macOS/Linux:
   source venv/bin/activate
   ```

3. **Install Dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Environment Configuration:**
   - Create a file named `.env` in the root directory (you can use `.env.template` as a starting point).
   - Add your Gemini API Key to the `.env` file:
     ```env
     GEMINI_API_KEY=your_gemini_api_key_here
     ```

5. **Run the Server:**
   ```bash
   python app.py
   ```
   The Flask server will start. Open your web browser and navigate to `http://127.0.0.1:5001`.

## Usage Details

When using the dashboard, you will need to authenticate your Gmail account.
**Important:** You must use a **Gmail App Password**, not your standard account password, to allow the application to securely connect via IMAP and SMTP without compromising your primary password. Your credentials are used per-request and are not hardcoded into the backend.
