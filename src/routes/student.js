'use strict';

const express = require('express');
const router = express.Router();
const { studentActionCooldownMiddleware } = require('../services/action-limiter');
const { requireStudent } = require('./student/shared');

router.use(requireStudent);
router.use(require('./student/growth-history'));
router.use('/training', require('./training').student);
router.use('/adventure', require('./adventure'));
router.use(studentActionCooldownMiddleware(2000));

router.use(require('./student/profile-social'));
router.use(require('./student/pet-care'));
router.use(require('./student/cosmetics-shop'));
router.use(require('./student/wardrobe-gacha'));

module.exports = router;
