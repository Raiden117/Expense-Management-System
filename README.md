Expense Management System (HEMN Stack)
This is my Expense Management System, built with the HEMN stack (HTML, Express, MongoDB, Node.js) (PS. I call it that "HEMN STACK"). It’s a web app for tracking income, expenses, and getting AI-powered financial insights using OpenRouter. Had to debug some API issues to get the AI working, and I’m stoked it’s running smoothly now!
Features

Secure user signup and login.
Add, view, and delete income and expense transactions.
AI-driven financial analysis via OpenRouter (e.g., “Tell me about my expenses”).
Export transactions to CSV or Excel.
Support for bank transactions (ready for future integrations).

Tech Stack

HTML/CSS/JavaScript: Frontend for login, transaction, and analysis pages.
Express & Node.js: Backend server and REST API.
MongoDB Atlas: Stores user data and transactions.
OpenRouter: AI analysis with the openai/gpt-4o model.
bcrypt: Password hashing for security.
axios: API calls to OpenRouter.
json2csv & ExcelJS: Export transactions as CSV/Excel.

Usage

Sign up or log in to manage transactions.
Use the analyzer page to get AI insights on your finances.
Export transactions as CSV or Excel.

Notes

Fixed 404/500 errors in OpenRouter API to get AI working.
.env and .gitignore keep things secure and clean.
Planning to add bank transaction integrations next.

Feel free to explore the code or contribute! #NodeJS #AI
