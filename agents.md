# Expense Sharing App

## 1. Project Goal

Build a simple, modern expense-sharing app inspired by Splitwise.

Users can connect with multiple friends individually and manage separate shared expenses with each friend.

There are no groups in the initial version. Every connection is a separate two-person expense relationship.

## 2. How It Works

1. Users create their own accounts.
2. Users find friends using their email addresses.
3. They send and accept connection requests.
4. A user can connect with multiple friends.
5. Each friendship has its own expense history and balance.
6. Either person can add expenses.
7. Both people can see shared expenses and activity.
8. The app calculates who owes whom.
9. Either person can record repayments.

## 3. Main Features

### Authentication
- Sign up and log in.
- Separate accounts for every user.
- Secure authentication.

### Friends
- Search for friends by email.
- Send connection requests.
- Accept or reject requests.
- Connect with multiple friends.
- View all connected friends.
- Open a separate expense dashboard for each friend.

### Expenses
- Add expense title and amount.
- Select who paid.
- Split expenses equally between the two connected users.
- Record who added the expense.
- View expense details.
- Edit or delete expenses with proper permissions.

### Shared Activity
- Both connected users see the same expense history.
- Display who added each expense.
- Display who paid.
- Show settlement activity.
- Keep separate activity for every friendship.

### Balances
- Show how much each friend owes you.
- Show how much you owe each friend.
- Calculate balances independently for each friendship.
- Record repayments.
- Update balances automatically.

## 4. Example

Krish connects with Rahul and Aman.

**With Rahul:**
- Krish pays ₹1,000 for dinner.
- Split equally: ₹500 each.
- Rahul owes Krish ₹500.

**With Aman:**
- Aman pays ₹600 for a movie.
- Split equally: ₹300 each.
- Krish owes Aman ₹300.

These balances and expense histories must remain completely separate.

Rahul must never be able to see Krish and Aman's expenses.

## 5. Technology

- Frontend: React + Vite + TypeScript
- Styling: Tailwind CSS
- Backend: Node.js + Express
- Database: PostgreSQL
- ORM: Prisma

## 6. Important Rules

- Support multiple individual friend connections.
- Each expense belongs to exactly one two-person connection.
- No groups in the initial version.
- Store money as integer paise.
- Track who added an expense separately from who paid.
- Expense shares must equal the original expense amount.
- Protect users' private data.
- Only connected users can access their shared expenses.
- Keep balance calculations accurate.

## 7. Design

- Clean, modern and minimal interface.
- Responsive on mobile and desktop.
- Easy friend list and individual expense dashboards.
- Simple balance overview.
- Avoid unnecessary animations and features.

## 8. Development Rules

- Build one feature at a time.
- Keep code simple and readable.
- Avoid unnecessary dependencies.
- Test each feature before moving forward.
- Ask before adding features outside this scope.

## 9. Main Priority

Build a reliable expense-sharing application where users can connect with multiple friends individually.

Every connection must have its own expenses, activity and balance.

Do not implement group functionality in the initial version.
