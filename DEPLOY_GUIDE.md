# UIMMS Deployment Guide - Quick Start

## 🚀 Quick Deployment Steps

### Step 1: Apply Database Migrations

```bash
cd c:\Users\semre\Music\project\UIMMS\server

# Generate Prisma Client
npx prisma generate

# Apply all migrations
npx prisma migrate deploy

# Or for development with auto-apply
npx prisma migrate dev
```

### Step 2: Restart the Server

```bash
# If running in development
npm run dev

# Or for production
npm run start
```

### Step 3: Verify Deployment

Open your browser and test:
- ✅ Login works: http://localhost:5173
- ✅ Can access internship configurations: `/internship-configurations`
- ✅ Generate a support letter for testing
- ✅ Check reference number format

---

## 📋 Migration Files Applied

The following migrations will be applied:

1. **20260921_add_document_workflow** - Document approval/signing workflow
2. **20260921_add_reference_sequencing** - Reference number generation
3. **20260921_add_document_versioning** - Document version tracking
4. **20260921_add_acceptance_verification** - Company acceptance verification

---

## ⚠️ Important Notes

### Before Running Migrations:
1. **Backup your database** (CRITICAL):
   ```bash
   # Windows (MySQL)
   mysqldump -u root -p uimms_db > backup_before_migration.sql
   ```

2. **Check current database state**:
   ```bash
   npx prisma migrate status
   ```

### If Migration Fails:
1. Check error message carefully
2. Verify database connection in `.env`
3. Ensure MySQL server is running
4. Restore from backup if needed:
   ```bash
   mysql -u root -p uimms_db < backup_before_migration.sql
   ```

---

## 🧪 Testing the New Features

### Test 1: Internship Configuration
```
1. Login as COORDINATOR
2. Navigate to /internship-configurations
3. Click "New configuration"
4. Fill in details:
   - Name: "IT 2025/2026 4-Month Internship"
   - Department: Select your department
   - Reporting Frequency: WEEKLY
   - Required Documents: Check all
   - Required Clearances: Check all
5. Save and verify it appears in the list
```

### Test 2: Document Workflow
```
1. Create a placement with status APPROVED
2. Generate support letter
3. Go to support letter management
4. Click "Approve" (should work for HOD/COORDINATOR)
5. After approval, click "Sign" (COORDINATOR only)
6. After signing, click "Stamp" (COORDINATOR only)
7. Finally, click "Issue"
8. Verify status changes at each step
```

### Test 3: Reference Numbers
```
1. Generate a support letter
2. Check the letterNumber field
3. Format should be: PREFIX/UIL/NNN/YEAR
   Example: KIOT/UIL/001/2018
4. Generate another letter
5. Verify counter increments: KIOT/UIL/002/2018
```

### Test 4: Document Versioning
```
1. Upload a document (e.g., acceptance letter)
2. Verify version = 1
3. Reject the document as COORDINATOR
4. Resubmit the document as student
5. Verify new version = 2
6. Go to /documents/:id/history
7. Should show both versions linked
```

### Test 5: Acceptance Verification
```
1. Submit acceptance with company details:
   - Company official name
   - Title
   - Email
   - Phone
   - Stipend offered: Yes
   - Amount: 5000 ETB
2. Verify information saved
3. As COORDINATOR, verify company stamp
4. Check verification timestamp recorded
```

---

## 🔧 Troubleshooting

### Problem: Migration fails with "table already exists"
**Solution**: The migration may have partially applied. Check which tables exist and manually fix or reset:
```bash
npx prisma migrate reset  # CAUTION: This drops all data!
```

### Problem: Prisma client out of sync
**Solution**: Regenerate the client:
```bash
npx prisma generate
```

### Problem: "Cannot find module '@prisma/client'"
**Solution**: Install dependencies:
```bash
npm install
npx prisma generate
```

### Problem: Server won't start
**Solution**: Check logs for specific error. Common issues:
- Database connection failed (check `.env`)
- Port already in use (kill process or change port)
- Missing environment variables

---

## 📞 Support

If you encounter issues:
1. Check the error logs in the terminal
2. Review `IMPLEMENTATION_COMPLETE.md` for detailed feature docs
3. Check `audit-report.md` for original requirements
4. Verify all environment variables are set correctly

---

## ✅ Success Indicators

You'll know deployment succeeded when:
- ✅ Server starts without errors
- ✅ All migrations show as "applied"
- ✅ Can login and navigate the system
- ✅ New features appear in the UI
- ✅ Support letters generate with proper reference numbers
- ✅ Document workflow buttons are visible

---

**Next Steps**: Once deployed successfully, review `IMPLEMENTATION_COMPLETE.md` for the full testing checklist and proceed with user acceptance testing.

Good luck! 🚀
