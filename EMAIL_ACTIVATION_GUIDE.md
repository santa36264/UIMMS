# Email Activation System - Implementation Guide

## Overview

The UIMMS system now includes a complete email-based account activation workflow that replaces temporary passwords with secure activation links sent via email.

## ✅ What's Been Implemented

### 1. **Email Service Infrastructure**
- ✅ Nodemailer integration with SMTP connection pooling
- ✅ Professional HTML email templates:
  - Account activation email
  - Password reset email
  - Welcome email (sent after activation)
  - General notification email
- ✅ Error handling and logging
- ✅ Rate limiting (max 10 messages/second)
- ✅ Connection pool (max 5 connections)

### 2. **Database Schema Updates**
- ✅ Added `isActivated` field (default: false)
- ✅ Added `activationToken` field (64-char unique hex)
- ✅ Added `activationTokenExpiry` field (24-hour expiry)
- ✅ Migration file created: `20260921_add_email_activation`
- ✅ Existing users auto-marked as activated

### 3. **Authentication Enhancements**
- ✅ Login now checks `isActivated` status
- ✅ Unactivated accounts get clear error message
- ✅ Password reset requires activated account
- ✅ New endpoints:
  - `POST /api/v1/auth/activate` - Activate account with token
  - `POST /api/v1/auth/resend-activation` - Resend activation email

### 4. **User Registration Updates**
- ✅ Student registration now:
  - Generates secure activation token
  - Sets placeholder password (user can't log in)
  - Sends activation email automatically
  - Removes `temporaryPassword` field requirement
- ⚠️ **Pending**: Academic supervisors, company supervisors, HOD registration (same pattern needed)

## 📋 Deployment Steps

### Step 1: Install Dependencies
```powershell
cd server
npm install
```

### Step 2: Configure SMTP Settings

Add to your `server/.env` file:

```env
# Email / SMTP Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-specific-password
SMTP_FROM_NAME=UIMMS
SMTP_FROM_EMAIL=noreply@youruniversity.edu
CLIENT_URL=http://localhost:5173
```

#### Gmail Configuration:
1. Enable 2-factor authentication on your Gmail account
2. Generate an "App Password": https://myaccount.google.com/apppasswords
3. Use the app password (not your regular password) in `SMTP_PASS`

#### Office 365 / Outlook Configuration:
```env
SMTP_HOST=smtp.office365.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@yourschool.edu
SMTP_PASS=your-password
```

#### Other SMTP Providers:
- **AWS SES**: smtp.us-east-1.amazonaws.com (port 587)
- **SendGrid**: smtp.sendgrid.net (port 587)
- **Mailgun**: smtp.mailgun.org (port 587)

### Step 3: Run Database Migration

```powershell
cd server
npx prisma generate
npx prisma migrate deploy
```

This will:
- Add activation fields to the `users` table
- Mark existing users as activated
- Create unique constraint on `activationToken`

### Step 4: Restart Server

```powershell
npm run dev
```

Check logs for:
```
✓ SMTP server is ready to send emails
```

If you see errors, verify your SMTP credentials.

## 🔧 Testing the System

### Test 1: Create New Student Account

```bash
POST http://localhost:5000/api/v1/students
Authorization: Bearer <coordinator-token>
Content-Type: application/json

{
  "firstName": "Test",
  "lastName": "Student",
  "email": "teststudent@example.com",
  "studentId": "STU12345",
  "programName": "Computer Science",
  "academicLevel": "YEAR_3",
  "departmentId": "<valid-dept-id>"
}
```

**Expected Result:**
- Account created successfully
- Activation email sent to teststudent@example.com
- User **cannot** log in yet

### Test 2: Try Login Before Activation

```bash
POST http://localhost:5000/api/v1/auth/login
Content-Type: application/json

{
  "email": "teststudent@example.com",
  "password": "any-password"
}
```

**Expected Response:**
```json
{
  "error": "Account not activated. Please check your email for the activation link.",
  "code": "ACCOUNT_NOT_ACTIVATED"
}
```

### Test 3: Activate Account

Check the activation email, copy the token from the URL, then:

```bash
POST http://localhost:5000/api/v1/auth/activate
Content-Type: application/json

{
  "token": "<activation-token-from-email>",
  "newPassword": "SecurePassword123!"
}
```

**Expected Result:**
- Account activated
- Password set
- Welcome email sent
- User can now log in

### Test 4: Login After Activation

```bash
POST http://localhost:5000/api/v1/auth/login
Content-Type: application/json

{
  "email": "teststudent@example.com",
  "password": "SecurePassword123!"
}
```

**Expected Result:**
- Login successful
- JWT tokens returned

### Test 5: Resend Activation Email

If user didn't receive the email:

```bash
POST http://localhost:5000/api/v1/auth/resend-activation
Content-Type: application/json

{
  "email": "teststudent@example.com"
}
```

**Expected Result:**
- New activation token generated
- New email sent (if account exists and not activated)

## 🔄 Activation Workflow

```
1. Admin creates user account
   ↓
2. System generates activation token (64-char hex)
   ↓
3. System sends activation email with link
   ↓
4. User clicks link in email
   ↓
5. User sets their password
   ↓
6. Account activated (isActivated = true)
   ↓
7. Welcome email sent
   ↓
8. User can now log in
```

## 📧 Email Templates Preview

### Activation Email
- **Subject**: Activate Your UIMMS Account
- **Content**: Welcome message, activation button, 24-hour expiry notice
- **Link**: `CLIENT_URL/auth/activate/:token`

### Password Reset Email
- **Subject**: Reset Your UIMMS Password
- **Content**: Reset button, security warnings, 1-hour expiry
- **Link**: `CLIENT_URL/auth/reset-password/:token`

### Welcome Email
- **Subject**: Welcome to UIMMS!
- **Content**: Role-specific instructions, dashboard link
- **Link**: `CLIENT_URL/dashboard`

## 🔒 Security Features

### Token Security
- ✅ 64-character cryptographically random hex tokens
- ✅ Stored with unique database constraint
- ✅ 24-hour expiry for activation tokens
- ✅ 1-hour expiry for password reset tokens
- ✅ Tokens cleared after use

### Email Security
- ✅ Rate limiting (10 emails/second max)
- ✅ Connection pooling prevents SMTP abuse
- ✅ Automatic retry logic with backoff
- ✅ Email failures don't block account creation
- ✅ Enumeration protection (generic responses)

### Password Security
- ✅ Placeholder password set during registration (unguessable)
- ✅ User sets real password during activation
- ✅ Strength validation enforced
- ✅ Argon2id hashing

## ⚠️ Troubleshooting

### Email Not Sending

**Check 1: SMTP Connection**
```javascript
// Test in server console
const emailService = require('./src/services/emailService');
console.log('Email service ready:', emailService.isReady());
```

**Check 2: SMTP Credentials**
- Verify SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
- For Gmail: ensure app password (not regular password)
- Check firewall/network allows outbound port 587

**Check 3: Server Logs**
```
Failed to send activation email to user@example.com: <error details>
```

### Activation Link Not Working

**Check 1: Token Expiry**
- Tokens expire after 24 hours
- Use `/auth/resend-activation` to generate new token

**Check 2: CLIENT_URL Mismatch**
- Verify `CLIENT_URL` in `.env` matches your frontend URL
- Default: `http://localhost:5173`

**Check 3: Token Format**
- Should be 64-character hex string
- Check for URL encoding issues

### User Already Activated

If trying to activate twice:
```json
{
  "error": "Account is already activated",
  "code": "ALREADY_ACTIVATED"
}
```

**Solution**: User should use `/auth/login` instead

## 📊 Migration Impact

### Database Changes
- 3 new columns in `users` table
- Existing users: `isActivated = true` (backward compatible)
- New users: `isActivated = false` until activated
- Index added on `activationToken` for performance

### API Changes
- ❌ **REMOVED**: `temporaryPassword` field from student creation
- ✅ **ADDED**: `/auth/activate` endpoint
- ✅ **ADDED**: `/auth/resend-activation` endpoint
- ✅ **MODIFIED**: `/auth/login` checks `isActivated`
- ✅ **MODIFIED**: `/auth/forgot-password` uses email service

### Client Changes Needed
Create new pages/components:
1. **Activation Page** (`/auth/activate/:token`)
   - Form with password input
   - Calls `POST /api/v1/auth/activate`
   - Redirects to login on success

2. **Resend Activation Page** (`/auth/resend-activation`)
   - Form with email input
   - Calls `POST /api/v1/auth/resend-activation`

3. **Update Student Form**
   - Remove `temporaryPassword` field
   - Add message: "Activation email will be sent"

## 🚀 Next Steps

### Immediate (Required for Production)
1. ✅ Configure SMTP settings in production `.env`
2. ✅ Run database migration
3. ⚠️ Update frontend activation pages
4. ⚠️ Update academic supervisor registration
5. ⚠️ Update company supervisor registration
6. ⚠️ Update HOD registration
7. ⚠️ Update bulk import to use activation

### Optional Enhancements
- [ ] Email template customization per university
- [ ] Multi-language email templates
- [ ] SMS activation as fallback
- [ ] Admin panel to manually resend activation emails
- [ ] Dashboard widget showing pending activations
- [ ] Automated reminder emails (after 48 hours)

## 📝 Files Modified

### Backend
- ✅ `server/package.json` - Added nodemailer dependency
- ✅ `server/prisma/schema.prisma` - Added activation fields
- ✅ `server/prisma/migrations/20260921_add_email_activation/` - Migration
- ✅ `server/src/services/emailService.js` - New email service
- ✅ `server/src/services/authService.js` - Activation functions
- ✅ `server/src/services/studentService.js` - Token generation
- ✅ `server/src/controllers/authController.js` - Activation endpoints
- ✅ `server/src/routes/v1/authRoutes.js` - New routes
- ✅ `server/src/validators/authValidators.js` - Activation schemas
- ✅ `server/src/validators/studentValidators.js` - Removed temp password
- ✅ `server/src/utils/tokenUtils.js` - Token utilities
- ✅ `server/.env.example` - SMTP configuration

### Frontend (Pending)
- ⚠️ `client/src/features/auth/ActivatePage.jsx` - **NEEDS CREATION**
- ⚠️ `client/src/features/auth/ResendActivationPage.jsx` - **NEEDS CREATION**
- ⚠️ `client/src/features/students/StudentForm.jsx` - **NEEDS UPDATE**

## 🎯 Success Criteria

✅ **System is production-ready when:**
1. SMTP configured and verified
2. Database migration applied
3. New student accounts receive activation emails
4. Users can activate via email link
5. Login rejects unactivated accounts
6. Password reset works with email service
7. Frontend activation pages created
8. All user types (student, supervisor, HOD) use activation

## 📞 Support

For issues:
1. Check server logs for email errors
2. Verify SMTP credentials
3. Test with a simple email first
4. Review this guide's troubleshooting section
5. Contact system administrator

---

**Implementation Date**: September 21, 2026  
**Version**: 1.0  
**Status**: ✅ Backend Complete | ⚠️ Frontend Pending
