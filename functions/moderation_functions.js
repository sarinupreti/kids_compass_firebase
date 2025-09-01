const functions = require('firebase-functions');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
// Remove duplicate initialization - it's already done in index.js

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: 'your-email@gmail.com',
    pass: 'your-app-password'
  }
});

// Send suspension email
exports.sendSuspensionEmail = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  try {
    const { userEmail, reason, duration, endDate } = data;
    
    const mailOptions = {
      from: 'your-email@gmail.com',
      to: userEmail,
      subject: 'Account Temporarily Suspended - Kids Compass',
      html: `
        <h2>Account Temporarily Suspended</h2>
        <p>Your account has been temporarily suspended for the following reason:</p>
        <p><strong>Reason:</strong> ${reason}</p>
        <p><strong>Duration:</strong> ${duration}</p>
        <p><strong>End Date:</strong> ${endDate}</p>
        <p>If you have any questions, please contact our support team.</p>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true };
  } catch (error) {
    console.error('Error sending suspension email:', error);
    throw new functions.https.HttpsError('internal', 'Failed to send email');
  }
});

// Send ban email
exports.sendBanEmail = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  try {
    const { userEmail, reason } = data;
    
    const mailOptions = {
      from: 'your-email@gmail.com',
      to: userEmail,
      subject: 'Account Permanently Banned - Kids Compass',
      html: `
        <h2>Account Permanently Banned</h2>
        <p>Your account has been permanently banned for the following reason:</p>
        <p><strong>Reason:</strong> ${reason}</p>
        <p>This decision is final and cannot be appealed.</p>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true };
  } catch (error) {
    console.error('Error sending ban email:', error);
    throw new functions.https.HttpsError('internal', 'Failed to send email');
  }
});

// Send unsuspension email
exports.sendUnsuspensionEmail = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  try {
    const { userEmail } = data;
    
    const mailOptions = {
      from: 'your-email@gmail.com',
      to: userEmail,
      subject: 'Account Access Restored - Kids Compass',
      html: `
        <h2>Account Access Restored</h2>
        <p>Your account suspension has been lifted. You can now access the app normally.</p>
        <p>Please ensure you follow our community guidelines to avoid future suspensions.</p>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true };
  } catch (error) {
    console.error('Error sending unsuspension email:', error);
    throw new functions.https.HttpsError('internal', 'Failed to send email');
  }
});

// Check user status and auto-unsuspend if expired
exports.checkUserStatus = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be authenticated');
  }

  try {
    const { userId } = data;
    const db = admin.firestore();
    
    const providerDoc = await db.collection('providers').doc(userId).get();
    
    if (providerDoc.exists) {
      const providerData = providerDoc.data();
      const status = providerData.status;
      
      // Check if suspension has expired
      if (status === 'suspended' && providerData.suspensionEndDate) {
        const endDate = providerData.suspensionEndDate.toDate();
        if (new Date() > endDate) {
          // Auto-unsuspend expired suspension
          await db.collection('providers').doc(userId).update({
            status: 'active',
            suspensionReason: null,
            suspensionStartDate: null,
            suspensionEndDate: null,
            suspensionDuration: null,
            lastModified: admin.firestore.FieldValue.serverTimestamp()
          });

          // Log the auto-unsuspension
          await db.collection('moderation_history').add({
            userId: userId,
            userType: 'provider',
            action: 'auto_unsuspend',
            reason: 'Suspension period expired',
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            adminId: 'system',
            adminEmail: 'system@kidscompass.com'
          });

          return { status: 'active', autoUnsuspended: true };
        }
      }
      
      return { status: status };
    }
    
    return { status: 'not_found' };
  } catch (error) {
    console.error('Error checking user status:', error);
    throw new functions.https.HttpsError('internal', 'Failed to check user status');
  }
});
