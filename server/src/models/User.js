const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { validateEmailValue, validateIndianPhone, validatePersonName } = require('../utils/validators');

const ROLES = ['admin', 'hr', 'manager', 'interviewer'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (v) => validateEmailValue(v).valid,
        message: 'Please provide a valid email',
      },
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: { type: String, enum: ROLES, default: 'interviewer' },
    department: { type: String, trim: true, maxlength: 80, default: '' },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (v) => !v || validateIndianPhone(v, { required: false }).valid,
        message: 'Enter a valid 10-digit Indian mobile number',
      },
    },
    profileImage: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
    isInvitedPending: { type: Boolean, default: false },
    inviteTokenHash: { type: String, default: '', select: false },
    inviteExpiresAt: { type: Date, default: null, select: false },
    resetPasswordTokenHash: { type: String, default: '', select: false },
    resetPasswordExpiresAt: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

userSchema.pre('validate', function (next) {
  if (this.name) {
    const check = validatePersonName(this.name, { min: 2, max: 80 });
    this.name = check.value || this.name;
  }
  if (this.phone) {
    const phoneCheck = validateIndianPhone(this.phone, { required: false });
    if (phoneCheck.valid) {
      this.phone = phoneCheck.value;
    }
  }
  next();
});

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.inviteTokenHash;
    delete ret.inviteExpiresAt;
    delete ret.resetPasswordTokenHash;
    delete ret.resetPasswordExpiresAt;
    delete ret.__v;
    return ret;
  },
});

userSchema.index({ inviteTokenHash: 1 }, { sparse: true });
userSchema.index({ resetPasswordTokenHash: 1 }, { sparse: true });

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
