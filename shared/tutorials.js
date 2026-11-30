/**
 * 24 guided tutorials. Shared by the API (progress bookkeeping) and the client
 * (spotlight walkthrough). Every `target` refers to a real data-tour anchor that
 * exists in the shipped interface — no walkthrough points at a missing control.
 */
export const TUTORIAL_COUNT = 24

const t = (id, category, title, summary, steps) => ({ id, category, title, summary, steps })

export const TUTORIALS = [
  t(1, 'Getting Started', 'Welcome to FixIt Money Manager', 'A quick tour of what FixIt does and where everything lives.', [
    { route: '/', target: '[data-tour="brand"]', title: 'This is FixIt', body: 'FixIt keeps your accounts, income, spending, budgets and savings in one place. The sidebar on desktop and the bottom bar on mobile are how you move around.' },
    { route: '/', target: '[data-tour="dashboard-stats"]', title: 'Your money at a glance', body: 'These cards show balance, income, expenses and savings. They always come from the records you enter — nothing is invented.' },
    { route: '/', target: '[data-tour="guide-button"]', title: 'Need help later?', body: 'The FixIt Guide button reopens this tour, links to tutorials and explains the current page.' },
  ]),
  t(2, 'Getting Started', 'Creating your account and setting up your profile', 'How registration, verification and your profile work.', [
    { route: '/', target: '[data-tour="topbar-user"]', title: 'Your account menu', body: 'Open the account menu to reach Settings, replay tutorials or sign out.' },
    { route: '/settings', target: '[data-tour="settings-profile"]', title: 'Profile details', body: 'Set the display name shown across FixIt. Your email is used for sign-in and verification.' },
    { route: '/settings', target: '[data-tour="settings-security"]', title: 'Verify and secure', body: 'Use “Send verification” to get a verification code, then confirm it. Change your password and review active sessions here.' },
  ]),
  t(3, 'Getting Started', 'Understanding the main dashboard', 'Read each dashboard card and chart correctly.', [
    { route: '/', target: '[data-tour="dashboard-stats"]', title: 'Four key numbers', body: 'Balance is what accounts hold after every transaction. Income and expenses cover the selected period. Savings progress counts only recorded contributions.' },
    { route: '/', target: '[data-tour="dashboard-chart"]', title: 'Income versus expenses', body: 'Each bar is a month of real transactions. Hover a bar for exact figures.' },
    { route: '/', target: '[data-tour="dashboard-recent"]', title: 'Recent activity', body: 'Your latest transactions, newest first. Tap one to edit it.' },
    { route: '/', target: '[data-tour="dashboard-budgets"]', title: 'Budget and goal progress', body: 'Budgets show spend against limit; goals show contributions against target.' },
  ]),
  t(4, 'Getting Started', 'Choosing your default currency', 'Set the currency used for new records and totals.', [
    { route: '/settings', target: '[data-tour="settings-currency"]', title: 'Default currency', body: 'New accounts, budgets and goals start in this currency.' },
    { route: '/', target: '[data-tour="topbar-currency"]', title: 'Display currency', body: 'Switch the dashboard display currency. Amounts in other currencies are converted with real exchange rates and always show the original figure too.' },
    { route: '/settings', target: '[data-tour="settings-formats"]', title: 'Number and date formats', body: 'Choose how amounts and dates are displayed. Stored data never changes.' },
  ]),
  t(5, 'Managing Money', 'Creating your first financial account', 'Add cash, savings, bank or e-wallet accounts.', [
    { route: '/accounts', target: '[data-tour="accounts-add"]', title: 'Add an account', body: 'Give it a name, a type, a currency and its current starting balance.' },
    { route: '/accounts', target: '[data-tour="accounts-list"]', title: 'Balances are calculated', body: 'Current balance = starting balance + income − expenses, plus or minus transfers. It is never edited directly, so it cannot drift.' },
    { route: '/accounts', target: '[data-tour="accounts-history"]', title: 'Account history', body: 'Open an account to see only its own transactions.' },
  ]),
  t(6, 'Managing Money', 'Recording your first income', 'Enter money you actually received.', [
    { route: '/transactions', target: '[data-tour="tx-add"]', title: 'New transaction', body: 'Choose Income, pick the account that received the money, enter the amount, category and date.' },
    { route: '/transactions', target: '[data-tour="tx-list"]', title: 'Confirm it landed', body: 'The transaction appears in the list and immediately increases that account balance.' },
    { route: '/', target: '[data-tour="dashboard-stats"]', title: 'Dashboard updates', body: 'Income for the period increases automatically — one record, one effect. No double counting.' },
  ]),
  t(7, 'Managing Money', 'Recording your first expense', 'Log spending so budgets stay accurate.', [
    { route: '/transactions', target: '[data-tour="tx-add"]', title: 'Add an expense', body: 'Choose Expense, then the account that paid, the amount, a category and the date.' },
    { route: '/transactions', target: '[data-tour="tx-filters"]', title: 'Filter to review', body: 'Filter by type, category, account or date range to check your spending.' },
    { route: '/budgets', target: '[data-tour="budgets-list"]', title: 'Budgets react', body: 'Any expense in a budgeted category counts toward that budget for the period.' },
  ]),
  t(8, 'Managing Money', 'Editing and deleting transactions', 'Correct mistakes without breaking balances.', [
    { route: '/transactions', target: '[data-tour="tx-list"]', title: 'Open a transaction', body: 'Select a row to edit amount, category, account, date or notes.' },
    { route: '/transactions', target: '[data-tour="tx-list"]', title: 'Delete safely', body: 'Deleting removes the entry and reverses its effect on the balance. Deleting a transfer removes both legs.' },
    { route: '/accounts', target: '[data-tour="accounts-list"]', title: 'Balances stay correct', body: 'Because balances are derived, edits are reflected instantly with no manual recalculation.' },
  ]),
  t(9, 'Managing Money', 'Understanding transfers between accounts', 'Move money without inflating income or expenses.', [
    { route: '/transactions', target: '[data-tour="tx-add"]', title: 'Choose Transfer', body: 'Pick the source account and the destination account.' },
    { route: '/transactions', target: '[data-tour="tx-add"]', title: 'Two currencies?', body: 'If accounts use different currencies, enter the received amount. FixIt stores both legs at their own currency value.' },
    { route: '/', target: '[data-tour="dashboard-stats"]', title: 'Not income', body: 'Transfers never count as income or expense. They only move balance between accounts.' },
  ]),
  t(10, 'Income and Planning', 'Creating and organizing income sources', 'Label where money comes from.', [
    { route: '/income', target: '[data-tour="income-sources"]', title: 'Add a source', body: 'Create sources such as Salary, Freelancing, YouTube, Maya or GCash.' },
    { route: '/income', target: '[data-tour="income-list"]', title: 'Income history', body: 'Every record is grouped by source so you can compare them.' },
  ]),
  t(11, 'Income and Planning', 'Recording YouTube, Maya, GCash and other income', 'Manual entry for creator and e-wallet earnings.', [
    { route: '/income', target: '[data-tour="income-add"]', title: 'Record income', body: 'Pick the source, enter the amount and currency, then the date received or expected.' },
    { route: '/income', target: '[data-tour="income-add"]', title: 'Manual by design', body: 'FixIt does not connect to Maya, GCash or YouTube yet, so nothing is verified automatically. You are recording what you were actually paid.' },
    { route: '/income', target: '[data-tour="income-list"]', title: 'Source summaries', body: 'Totals per source help you see which platform earns most.' },
  ]),
  t(12, 'Income and Planning', 'Estimated, pending and received income', 'Keep expectations separate from money in hand.', [
    { route: '/income', target: '[data-tour="income-add"]', title: 'Estimated vs actual', body: '“Estimated” is a projection. “Actual” is what you were really paid.' },
    { route: '/income', target: '[data-tour="income-list"]', title: 'Pending vs completed', body: 'Pending means not paid yet — it does not touch your balance. Completed requires an account and creates exactly one linked transaction.' },
    { route: '/income', target: '[data-tour="income-list"]', title: 'No double counting', body: 'Marking a record completed updates the same record and its linked transaction, so the amount is counted once.' },
  ]),
  t(13, 'Income and Planning', 'Creating and managing budgets', 'Set limits per category and period.', [
    { route: '/budgets', target: '[data-tour="budgets-add"]', title: 'New budget', body: 'Choose an expense category, a limit, monthly or yearly, and an alert threshold.' },
    { route: '/budgets', target: '[data-tour="budgets-list"]', title: 'Track the progress bar', body: 'Spent comes from real transactions in that category for the current period.' },
    { route: '/notifications', target: '[data-tour="notifications-list"]', title: 'Alerts', body: 'Crossing the threshold creates a notification, once per budget per period.' },
  ]),
  t(14, 'Income and Planning', 'Understanding spending analytics', 'Read the charts and export a report.', [
    { route: '/analytics', target: '[data-tour="analytics-chart"]', title: 'Where money goes', body: 'Category breakdown, income by source and monthly comparison all use stored records.' },
    { route: '/analytics', target: '[data-tour="analytics-export"]', title: 'Export', body: 'Download your data as JSON at any time from Analytics or Settings.' },
  ]),
  t(15, 'Income and Planning', 'Creating savings goals', 'Define a target and a date.', [
    { route: '/savings', target: '[data-tour="goals-add"]', title: 'New goal', body: 'Name the goal, set the target amount and currency, optionally a target date and a linked account.' },
    { route: '/savings', target: '[data-tour="goals-list"]', title: 'Progress', body: 'Progress is contributions divided by target — it does not move account balances by itself.' },
  ]),
  t(16, 'Income and Planning', 'Tracking savings progress', 'Record contributions over time.', [
    { route: '/savings', target: '[data-tour="goals-list"]', title: 'Add a contribution', body: 'Record each amount you set aside with its date.' },
    { route: '/savings', target: '[data-tour="goals-list"]', title: 'History and completion', body: 'Every contribution is listed. Reaching the target creates a notification.' },
  ]),
  t(17, 'FixIt AI and Coins', 'Introducing FixIt AI', 'A real assistant that reads your records when allowed.', [
    { route: '/ai', target: '[data-tour="ai-chat"]', title: 'Ask about your money', body: 'FixIt AI answers using your recorded data — and says so when information is missing.' },
    { route: '/ai', target: '[data-tour="ai-usage"]', title: 'Cost per answer', body: 'Each answer costs coins, shown before you send. AI data access is controlled in Settings.' },
  ]),
  t(18, 'FixIt AI and Coins', 'Asking questions and using suggested prompts', 'Start fast with ready-made questions.', [
    { route: '/ai', target: '[data-tour="ai-suggestions"]', title: 'Suggested questions', body: 'Tap any suggestion to send it immediately. Categories cover understanding, improving, income and app help.' },
    { route: '/ai', target: '[data-tour="ai-input"]', title: 'Type your own', body: 'Ask anything about your accounts, budgets or how to use a feature.' },
  ]),
  t(19, 'FixIt AI and Coins', 'Turning AI voice on and off', 'Optional speech output and input.', [
    { route: '/ai', target: '[data-tour="ai-voice"]', title: 'Voice toggle', body: 'Voice is off by default. Turn it on to hear answers read aloud; stop playback at any time.' },
    { route: '/settings', target: '[data-tour="settings-voice"]', title: 'Voice preferences', body: 'Change the preference, choose an available voice and enable speech-to-text where your browser supports it.' },
  ]),
  t(20, 'FixIt AI and Coins', 'Understanding FixIt Coins', 'The virtual credit ledger.', [
    { route: '/coins', target: '[data-tour="coins-balance"]', title: 'Your balance', body: 'Coins are credited only by verified rewards and promotions. The ledger lists every change.' },
    { route: '/coins', target: '[data-tour="coins-daily"]', title: 'Daily promotional reward', body: 'One claim per day, enforced on the server so it cannot be repeated.' },
  ]),
  t(21, 'FixIt AI and Coins', 'Understanding rewarded advertisements', 'What is and is not connected yet.', [
    { route: '/ads', target: '[data-tour="ads-panel"]', title: 'Honest status', body: 'No ad provider is connected yet, so this section shows the requirement instead of fake ads.' },
    { route: '/ads', target: '[data-tour="ads-panel"]', title: 'What it will need', body: 'An approved ad account, a rewarded ad unit and server-side verification before any coin is credited.' },
  ]),
  t(22, 'Advanced', 'Managing multiple currencies and exchange rates', 'Converted totals with visible sources.', [
    { route: '/settings', target: '[data-tour="settings-currency"]', title: 'Default currency', body: 'Set the currency for new records.' },
    { route: '/analytics', target: '[data-tour="analytics-fx"]', title: 'Rates and overrides', body: 'Refresh provider rates or add your own rate for a currency pair. Converted totals show the rate used.' },
  ]),
  t(23, 'Advanced', 'Privacy, security and account settings', 'Control access and protect your data.', [
    { route: '/settings', target: '[data-tour="settings-privacy"]', title: 'AI data access', body: 'Turn off AI data access and the assistant stops receiving your financial summary.' },
    { route: '/settings', target: '[data-tour="settings-security"]', title: 'Security', body: 'Sessions, password changes and account deletion live here. Deletion removes your records permanently.' },
  ]),
  t(24, 'Advanced', 'Using the Help Center and repeating tutorials', 'Replay any tutorial at any time.', [
    { route: '/help', target: '[data-tour="help-tutorials"]', title: 'Help Center', body: 'All 24 tutorials are listed with progress. Restart one or replay everything.' },
    { route: '/settings', target: '[data-tour="settings-tutorials"]', title: 'Replay from Settings', body: 'Reset tutorial progress and the welcome tour will offer itself again.' },
  ]),
]

export const tutorialById = (id) => TUTORIALS.find((item) => item.id === Number(id)) || null
