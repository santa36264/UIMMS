import nodemailer from 'nodemailer';
import logger from '../utils/logger.js';

/**
 * Email Service
 * Handles all email sending functionality with SMTP configuration
 */
class EmailService {
  constructor() {
    this.transporter = null;
    this.initialized = false;
    this.initializeTransporter();
  }

  /**
   * Initialize the SMTP transporter with connection pooling
   */
  initializeTransporter() {
    try {
      const config = {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '587'),
        secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
        pool: true, // Use pooled connections
        maxConnections: 5,
        maxMessages: 100,
        rateLimit: 10, // Max 10 messages per second
      };

      // Create transporter
      this.transporter = nodemailer.createTransport(config);

      // Verify connection configuration
      this.transporter.verify((error, success) => {
        if (error) {
          logger.error('SMTP connection failed:', error);
          this.initialized = false;
        } else {
          logger.info('SMTP server is ready to send emails');
          this.initialized = true;
        }
      });
    } catch (error) {
      logger.error('Failed to initialize email transporter:', error);
      this.initialized = false;
    }
  }

  /**
   * Check if email service is initialized and ready
   */
  isReady() {
    return this.initialized && this.transporter;
  }

  /**
   * Send an email
   * @param {Object} options - Email options
   * @param {string} options.to - Recipient email address
   * @param {string} options.subject - Email subject
   * @param {string} options.html - HTML content
   * @param {string} options.text - Plain text content (fallback)
   * @returns {Promise<Object>} Send result
   */
  async sendEmail({ to, subject, html, text }) {
    if (!this.isReady()) {
      throw new Error('Email service is not initialized. Check SMTP configuration.');
    }

    try {
      const mailOptions = {
        from: `"${process.env.SMTP_FROM_NAME || 'UIMMS'}" <${process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER}>`,
        to,
        subject,
        html,
        text: text || this.stripHtml(html), // Auto-generate text version if not provided
      };

      const info = await this.transporter.sendMail(mailOptions);
      logger.info(`Email sent successfully to ${to}: ${info.messageId}`);
      
      return {
        success: true,
        messageId: info.messageId,
        response: info.response,
      };
    } catch (error) {
      logger.error(`Failed to send email to ${to}:`, error);
      throw error;
    }
  }

  /**
   * Send account activation email
   * @param {string} email - User email
   * @param {string} name - User full name
   * @param {string} activationToken - Activation token
   * @returns {Promise<Object>} Send result
   */
  async sendActivationEmail(email, name, activationToken) {
    const activationUrl = `${process.env.CLIENT_URL}/auth/activate/${activationToken}`;
    
    const subject = 'Activate Your UIMMS Account';
    const html = this.getActivationEmailTemplate(name, activationUrl);

    return this.sendEmail({ to: email, subject, html });
  }

  /**
   * Send password reset email
   * @param {string} email - User email
   * @param {string} name - User full name
   * @param {string} resetToken - Password reset token
   * @returns {Promise<Object>} Send result
   */
  async sendPasswordResetEmail(email, name, resetToken) {
    const resetUrl = `${process.env.CLIENT_URL}/auth/reset-password/${resetToken}`;
    
    const subject = 'Reset Your UIMMS Password';
    const html = this.getPasswordResetEmailTemplate(name, resetUrl);

    return this.sendEmail({ to: email, subject, html });
  }

  /**
   * Send welcome email after successful activation
   * @param {string} email - User email
   * @param {string} name - User full name
   * @param {string} role - User role
   * @returns {Promise<Object>} Send result
   */
  async sendWelcomeEmail(email, name, role) {
    const subject = 'Welcome to UIMMS!';
    const html = this.getWelcomeEmailTemplate(name, role);

    return this.sendEmail({ to: email, subject, html });
  }

  /**
   * Send notification email
   * @param {string} email - User email
   * @param {string} subject - Email subject
   * @param {string} message - Email message
   * @returns {Promise<Object>} Send result
   */
  async sendNotificationEmail(email, subject, message) {
    const html = this.getNotificationEmailTemplate(message);

    return this.sendEmail({ to: email, subject, html });
  }

  /**
   * Get activation email HTML template
   */
  getActivationEmailTemplate(name, activationUrl) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; padding: 12px 30px; background: #667eea; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎓 Welcome to UIMMS</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>Your UIMMS account has been created successfully! To get started, please activate your account by clicking the button below:</p>
            <div style="text-align: center;">
              <a href="${activationUrl}" class="button">Activate Account</a>
            </div>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #667eea;">${activationUrl}</p>
            <p><strong>Note:</strong> This activation link will expire in 24 hours.</p>
            <p>If you didn't create this account, please ignore this email.</p>
            <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
            <p style="font-size: 14px; color: #666;">Need help? Contact your system administrator.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} University Internship Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Get password reset email HTML template
   */
  getPasswordResetEmailTemplate(name, resetUrl) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; padding: 12px 30px; background: #f5576c; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          .warning { background: #fff3cd; border-left: 4px solid #ffc107; padding: 10px; margin: 15px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🔐 Password Reset Request</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>We received a request to reset your password for your UIMMS account. Click the button below to create a new password:</p>
            <div style="text-align: center;">
              <a href="${resetUrl}" class="button">Reset Password</a>
            </div>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; color: #f5576c;">${resetUrl}</p>
            <div class="warning">
              <strong>⚠️ Security Notice:</strong>
              <ul style="margin: 5px 0;">
                <li>This link will expire in 1 hour</li>
                <li>If you didn't request this reset, please ignore this email</li>
                <li>Your password will remain unchanged</li>
              </ul>
            </div>
            <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
            <p style="font-size: 14px; color: #666;">For security reasons, never share this link with anyone.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} University Internship Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Get welcome email HTML template
   */
  getWelcomeEmailTemplate(name, role) {
    const roleMessages = {
      STUDENT: 'You can now apply for internships, track your progress, and submit reports.',
      ACADEMIC_SUPERVISOR: 'You can now supervise students, review reports, and provide evaluations.',
      COMPANY_SUPERVISOR: 'You can now manage company placements and supervise interns.',
      COORDINATOR: 'You can now manage internship programs and coordinate activities.',
      HOD: 'You can now oversee departmental internship operations.',
      ADMIN: 'You have full administrative access to the system.',
    };

    const dashboardUrl = `${process.env.CLIENT_URL}/dashboard`;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .button { display: inline-block; padding: 12px 30px; background: #4facfe; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
          .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
          .feature-box { background: white; padding: 15px; margin: 10px 0; border-radius: 5px; border-left: 4px solid #4facfe; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🎉 Welcome to UIMMS!</h1>
          </div>
          <div class="content">
            <h2>Hello ${name},</h2>
            <p>Your account has been successfully activated! You're now ready to use the University Internship Management System.</p>
            <div class="feature-box">
              <strong>Your Role:</strong> ${role.replace('_', ' ')}<br>
              ${roleMessages[role] || 'You can now access the system.'}
            </div>
            <div style="text-align: center;">
              <a href="${dashboardUrl}" class="button">Go to Dashboard</a>
            </div>
            <h3>Getting Started:</h3>
            <ul>
              <li>Complete your profile information</li>
              <li>Explore the dashboard features</li>
              <li>Check notifications for important updates</li>
              <li>Contact support if you need assistance</li>
            </ul>
            <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
            <p style="font-size: 14px; color: #666;">Have questions? Contact your system administrator for help.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} University Internship Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Get notification email HTML template
   */
  getNotificationEmailTemplate(message) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
          .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
          .footer { text-align: center; margin-top: 20px; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>📬 UIMMS Notification</h1>
          </div>
          <div class="content">
            ${message}
            <hr style="border: none; border-top: 1px solid #ddd; margin: 20px 0;">
            <p style="font-size: 14px; color: #666;">This is an automated notification from UIMMS.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} University Internship Management System. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  /**
   * Strip HTML tags for plain text version
   */
  stripHtml(html) {
    return html
      .replace(/<style[^>]*>.*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Close the transporter connection pool
   */
  async close() {
    if (this.transporter) {
      this.transporter.close();
      logger.info('Email transporter closed');
    }
  }
}

// Export singleton instance
export default new EmailService();
