
import React, { useState } from 'react';
import { BarChart, PieChart, LineChart } from 'react-native-chart-kit';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
} from 'firebase/auth';

import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp,
  addDoc,
  collection,
  getDocs,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';

import { auth, db } from './firebaseConfig';
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
  CLOUDINARY_API_KEY,
} from './cloudinaryConfig';
import ProjectsScreen from './ProjectsScreen';
import ServicesScreen from './ServicesScreen';

import {
   ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,

  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

// ========================================
// EKASI CONNECT BRAND COLOURS
// ========================================

const NAVY_BLUE = '#002B5C';
const ORANGE = '#FF7900';
const WHITE = '#FFFFFF';
const LIGHT_GREY = '#F4F6F9';

// ========================================
// TYPESCRIPT TYPES
// ========================================

type UserRole = 'community_member' | 'business_owner' | 'admin';
type RegistrationRole = Exclude<UserRole, 'admin'>;

type BusinessListing = {
  id: string;
  ownerUid: string;
  businessName: string;
  category: string;
  description: string;
  location: string;
  phone: string;
  imageUrl?: string;
};

// A job advertisement saved in the Firestore 'jobs' collection.
type JobListing = {
  id: string;
  ownerUid: string;
  jobTitle: string;
  companyName: string;
  description: string;
  location: string;
  employmentType: string;
  salary: string;
  applicationPhone: string;
  applicationEmail: string;
};

// ========================================
// REUSABLE BUTTON COMPONENT
// ========================================

type AppButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
};

const AppButton = ({
  title,
  onPress,
  disabled = false,
}: AppButtonProps) => {
  return (
    <Pressable
      style={[styles.button, disabled && styles.disabledButton]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </Pressable>
  );
};

// ========================================
// REUSABLE INPUT COMPONENT
// ========================================

type AppInputProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  multiline?: boolean;
};

const AppInput = ({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  keyboardType = 'default',
  multiline = false,
}: AppInputProps) => {
  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>

      <TextInput
        style={multiline ? styles.multilineInput : styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#888888"
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        multiline={multiline}
      />
    </View>
  );
};

// ========================================
// MAIN APP
// ========================================

export default function App() {
  // ========================================
  // NAVIGATION STATE
  // ========================================

  const [screen, setScreen] = useState<
    | 'splash'
    | 'welcome'
    | 'register'
    | 'login'
    | 'forgotPassword'
    | 'home'
    | 'businesses'
    | 'addBusiness'
    | 'jobs'
    | 'addJob'
    | 'jobDetails'
    | 'packages'
    | 'packageDetails'
    | 'mySubscription'
    | 'projects'
    | 'services'
    | 'analytics'
    | 'account'
  >('splash');

  // ========================================
  // REGISTRATION STATE
  // ========================================

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [selectedRole, setSelectedRole] =
    useState<RegistrationRole>('community_member');

  // ========================================
  // LOGIN STATE
  // ========================================

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');

  // ========================================
  // USER PROFILE STATE
  // ========================================

  const [profileRole, setProfileRole] =
    useState<UserRole>('community_member');

  const [profilePhone, setProfilePhone] = useState('');

  // Stores the signed-in user's profile photo URL.
  // Firebase Authentication's photoURL is used as the initial fallback.
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(
    auth.currentUser?.photoURL || null
  );

  // Stores the totals displayed on the administrator-only dashboard.
  const [analytics, setAnalytics] = useState({
    users: 0,
    businesses: 0,
    jobs: 0,
    projects: 0,
    services: 0,
  });

  // User-role totals used by the pie chart.
  const [userRoleChartData, setUserRoleChartData] = useState([
    { name: 'Community members', population: 0, color: '#FF7900', legendFontColor: '#465161', legendFontSize: 11 },
    { name: 'Business owners', population: 0, color: '#002B5C', legendFontColor: '#465161', legendFontSize: 11 },
    { name: 'Administrators', population: 0, color: '#21A179', legendFontColor: '#465161', legendFontSize: 11 },
  ]);

  // Monthly counts of new documents across the five platform collections.
  const [monthlyActivity, setMonthlyActivity] = useState({
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
    datasets: [{ data: [0, 0, 0, 0, 0, 0] }],
  });

  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);


  // ========================================
  // BUSINESS ADVERTISEMENT STATE
  // ========================================

  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [businessDescription, setBusinessDescription] = useState('');
  const [businessLocation, setBusinessLocation] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');

  // Holds the local photo selected for the business advertisement.
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);

  // Stores business advertisements retrieved from Firestore.
  const [businesses, setBusinesses] =
    useState<BusinessListing[]>([]);

  const [isLoadingBusinesses, setIsLoadingBusinesses] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ========================================
  // JOB ADVERTISEMENT STATE
  // ========================================

  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [jobSearch, setJobSearch] = useState('');
  const [showMyJobsOnly, setShowMyJobsOnly] = useState(false);
  const [selectedJob, setSelectedJob] = useState<JobListing | null>(null);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState('');
  const [jobCompanyName, setJobCompanyName] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [jobLocation, setJobLocation] = useState('');
  const [jobEmploymentType, setJobEmploymentType] = useState('Full-time');
  const [jobSalary, setJobSalary] = useState('');
  const [jobApplicationPhone, setJobApplicationPhone] = useState('');
  const [jobApplicationEmail, setJobApplicationEmail] = useState('');

  // ========================================
  // MONTHLY ADVERTISING PACKAGE STATE
  // Payment is not connected yet, so selections remain pending.
  // ========================================
  type AdvertisingPackage = {
    id: 'basic' | 'standard' | 'premium';
    name: string;
    price: number;
    description: string;
    features: string[];
  };

  const advertisingPackages: AdvertisingPackage[] = [
    { id: 'basic', name: 'Basic', price: 50, description: 'An affordable way to introduce your business or vacancy to the community.', features: ['One advertisement', 'Business or job details', 'Contact information and location', 'Standard listing visibility'] },
    { id: 'standard', name: 'Standard', price: 100, description: 'More promotional space to help your advertisement stand out.', features: ['One advertisement', 'Business logo or photos where relevant', 'Priority listing label', 'Greater promotional visibility'] },
    { id: 'premium', name: 'Premium', price: 150, description: 'Maximum promotional exposure within the available package options.', features: ['One featured advertisement', 'Featured promotional badge', 'Priority placement', 'Business logo or photos where relevant'] },
  ];
  const [selectedPackageId, setSelectedPackageId] = useState<AdvertisingPackage['id'] | null>(null);
  const [activePackageId, setActivePackageId] = useState<AdvertisingPackage['id'] | null>(null);
  const [isSavingPackage, setIsSavingPackage] = useState(false);

  // Load the signed-in user's saved subscription from Firestore.
  // The subscription document ID is the user's Firebase Authentication UID.
  const loadUserSubscription = async (userId: string) => {
    try {
      const subscriptionDocument = await getDoc(doc(db, 'subscriptions', userId));

      if (!subscriptionDocument.exists()) {
        setActivePackageId(null);
        return;
      }

      const subscriptionData = subscriptionDocument.data();
      const savedPackageId = subscriptionData.packageId as AdvertisingPackage['id'];
      const packageExists = advertisingPackages.some((item) => item.id === savedPackageId);

      setActivePackageId(packageExists ? savedPackageId : null);
    } catch (error: any) {
      console.log('LOAD SUBSCRIPTION ERROR:', error);
      Alert.alert('Subscription unavailable', 'We could not load your saved package. Please try again.');
    }
  };

  // ========================================
  // REGISTRATION FUNCTION
  // ========================================

  
const handleRegister = async () => {
  if (isSubmitting) return;

  // Display messages correctly on web and Android.
  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Check that all fields have been completed.
  if (
    !fullName.trim() ||
    !email.trim() ||
    !phone.trim() ||
    !password ||
    !confirmPassword
  ) {
    showMessage(
      'Missing information',
      'Please complete all registration fields.'
    );
    return;
  }

  // Validate email format.
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (!emailPattern.test(email.trim())) {
    showMessage(
      'Invalid email',
      'Enter a valid email address, for example name@example.com.'
    );
    return;
  }
  // Validate South African phone numbers.
// Accepts formats such as:
// 0821234567
// 082 123 4567
// +27821234567
// 27821234567

const cleanPhone = phone.trim().replace(/[\s()-]/g, '');

const southAfricanPhonePattern = /^(?:\+27|27|0)[1-9]\d{8}$/;

if (!southAfricanPhonePattern.test(cleanPhone)) {
  showMessage(
    'Invalid phone number',
    'Please enter a valid South African phone number, for example 082 123 4567 or +27 82 123 4567.'
  );
  return;
}

  // Require a strong password.
  const strongPasswordPattern =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,}$/;

  if (!strongPasswordPattern.test(password)) {
    showMessage(
      'Weak password',
      'Use at least 10 characters, including uppercase and lowercase letters, a number and a special character.'
    );
    return;
  }

  // Check that both passwords match.
  if (password !== confirmPassword) {
    showMessage(
      'Password mismatch',
      'Your passwords do not match.'
    );
    return;
  }

  setIsSubmitting(true);

  try {
    // Create the Firebase Authentication account.
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password
    );

    // Save the user's display name in Firebase Authentication.
    await updateProfile(userCredential.user, {
      displayName: fullName.trim(),
    });

    // Save the user's profile information in Firestore.
    await setDoc(
      doc(db, 'users', userCredential.user.uid),
      {
        uid: userCredential.user.uid,
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        role: selectedRole,
        createdAt: serverTimestamp(),
      }
    );

    // Update the user's application profile.
    setProfileRole(selectedRole);
    setProfilePhone(phone.trim());
    setProfileImageUrl(userCredential.user.photoURL || null);
    setActivePackageId(null);

    // Clear the registration fields.
    setFullName('');
    setEmail('');
    setPhone('');
    setPassword('');
    setConfirmPassword('');

    // Save the email for the login screen.
    setLoginEmail(email.trim().toLowerCase());

    // The user is already signed in after registration.
    // No email verification or sign-out is required.

    showMessage(
      'Registration successful',
      'Your eKasi Connect account has been created successfully.'
    );

    // Navigate directly to the home screen.
    setScreen('home');

  } catch (error: any) {
    console.log('REGISTRATION ERROR:', error);

    let message = 'We could not create your account.';

    if (error?.code === 'auth/email-already-in-use') {
      message = 'This email address is already registered.';
    } else if (error?.code === 'auth/invalid-email') {
      message = 'Please enter a valid email address.';
    } else if (error?.code === 'auth/weak-password') {
      message = 'Please choose a stronger password.';
    } else if (
      error?.code === 'permission-denied' ||
      error?.code === 'firestore/permission-denied'
    ) {
      message = 'Firestore denied permission to create your profile.';
    }

    showMessage('Registration failed', message);

  } finally {
    setIsSubmitting(false);
  }
};


  // ========================================
  // LOGIN FUNCTION
  // ========================================

const handleLogin = async () => {
  if (isSubmitting) return;

  // Display messages correctly on web and Android.
  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Check that email and password have been entered.
  if (!loginEmail.trim() || !loginPassword) {
    showMessage(
      'Missing information',
      'Please enter your email and password.'
    );
    return;
  }

  // Validate the email format.
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (!emailPattern.test(loginEmail.trim())) {
    showMessage(
      'Invalid email',
      'Please enter a valid email address.'
    );
    return;
  }

  setIsSubmitting(true);

  try {
    // Authenticate the user with Firebase.
    const userCredential = await signInWithEmailAndPassword(
      auth,
      loginEmail.trim().toLowerCase(),
      loginPassword
    );

    // Retrieve the user's role from Firestore.
    const userDocument = await getDoc(
      doc(db, 'users', userCredential.user.uid)
    );

    if (userDocument.exists()) {
      const userData = userDocument.data();

      // Restore the user's saved role.
      setProfileRole(
        userData.role === 'admin'
          ? 'admin'
          : userData.role === 'business_owner'
            ? 'business_owner'
            : 'community_member'
      );

      setProfilePhone(userData.phone || '');
    } else {
      showMessage(
        'Profile not found',
        'Your account profile could not be found. Please contact support.'
      );

      await signOut(auth);
      return;
    }

    // Load the user's Firebase profile photo.
    setProfileImageUrl(userCredential.user.photoURL || null);

    // Restore the user's saved advertising package.
    await loadUserSubscription(userCredential.user.uid);

    setLoginPassword('');

    // Navigate to the home screen after successful login.
    setScreen('home');

  } catch (error: any) {
    console.log('LOGIN ERROR:', error);

    let message = 'Login failed. Please check your details.';

    if (
      error?.code === 'auth/invalid-credential' ||
      error?.code === 'auth/wrong-password' ||
      error?.code === 'auth/invalid-login-credentials'
    ) {
      message = 'Incorrect email or password.';
    } else if (error?.code === 'auth/user-not-found') {
      message = 'No account was found with that email.';
    } else if (error?.code === 'auth/too-many-requests') {
      message = 'Too many attempts. Please try again later.';
    } else if (error?.code === 'auth/network-request-failed') {
      message = 'Network error. Please check your internet connection.';
    }

    showMessage('Login failed', message);

  } finally {
    setIsSubmitting(false);
  }
};

  // ========================================
  // LOAD BUSINESS ADVERTISEMENTS
  // ========================================

  const loadBusinesses = async () => {
    setIsLoadingBusinesses(true);

    try {
      const businessSnapshot =
        await getDocs(collection(db, 'businesses'));

      const businessList: BusinessListing[] =
        businessSnapshot.docs.map((businessDocument) => {
          const data = businessDocument.data();

          return {
            id: businessDocument.id,
            ownerUid: data.ownerUid,
            businessName: data.businessName,
            category: data.category,
            description: data.description,
            location: data.location,
            phone: data.phone,
            imageUrl: data.imageUrl || '',
          };
        });

      setBusinesses(businessList);

    } catch (error) {
      console.log('LOAD BUSINESSES ERROR:', error);

      Alert.alert(
        'Unable to load businesses',
        'Please try again.'
      );

    } finally {
      setIsLoadingBusinesses(false);
    }
  };

  // ========================================
  // OPEN BUSINESS DIRECTORY
  // ========================================

  const openBusinesses = async () => {
    setScreen('businesses');
    await loadBusinesses();
  };

  // ========================================
  // CHOOSE BUSINESS PHOTO
  // ========================================

  const handleChooseBusinessImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Photo permission required',
          'Please allow eKasi Connect to access your photos.'
        );

        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedImageUri(result.assets[0].uri);
      }

    } catch (error) {
      Alert.alert(
        'Photo selection failed',
        'We could not open your photo library. Please try again.'
      );
    }
  };

  // ========================================
  // UPLOAD PHOTO TO CLOUDINARY
  // ========================================
// UPLOAD BUSINESS PHOTO TO CLOUDINARY

  // Upload the selected business photo to Cloudinary.
// Upload the selected business photo to Cloudinary.
// UPLOAD BUSINESS PHOTO TO CLOUDINARY
// ========================================
// UPLOAD BUSINESS PHOTO TO CLOUDINARY
// ========================================
// ========================================
// UPLOAD BUSINESS PHOTO TO CLOUDINARY
// ========================================

// ==========================================
// UPLOAD BUSINESS PHOTO TO CLOUDINARY
// ==========================================


const uploadBusinessImage = async (
  imageUri: string
): Promise<string> => {
  try {
    // Step 1: Create FormData for Cloudinary.
    const formData = new FormData();

    // Step 2: Attach the image differently depending on the platform.
    if (Platform.OS === 'web') {
      // WEB: Read the selected image as a browser Blob.
      // This avoids the Expo File path error in Chrome.
      const imageResponse = await fetch(imageUri);

      if (!imageResponse.ok) {
        throw new Error('Could not read the selected business image.');
      }

      const imageBlob = await imageResponse.blob();

      if (imageBlob.size === 0) {
        throw new Error('The selected business image is empty.');
      }

      // Determine the image filename and file type.
      const imageExtension = imageBlob.type.split('/')[1] || 'jpg';
      const fileName = `business-photo.${imageExtension}`;

      // Attach the browser Blob to the upload form.
      formData.append('file', imageBlob, fileName);

    } else {
      // ANDROID / iOS: Use Expo's File API.
      const imageFile = new File(imageUri);

      // Confirm that the selected image exists.
      if (!imageFile.exists) {
        throw new Error('Selected business image does not exist.');
      }

      // Attach the Expo File object.
      formData.append('file', imageFile as any);
    }

    // Step 3: Attach the unsigned Cloudinary upload preset.
    formData.append(
      'upload_preset',
      CLOUDINARY_UPLOAD_PRESET
    );

    formData.append('api_key', CLOUDINARY_API_KEY);

    // Step 4: Create the Cloudinary upload URL.
    const uploadUrl =
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

    console.log('CLOUD NAME:', CLOUDINARY_CLOUD_NAME);
    console.log('UPLOAD PRESET:', CLOUDINARY_UPLOAD_PRESET);
    console.log('PLATFORM:', Platform.OS);
    console.log('IMAGE URI:', imageUri);

    // Step 5: Upload the image.
    // Chrome uses normal fetch; mobile uses Expo fetch.
    const response =
      Platform.OS === 'web'
        ? await fetch(uploadUrl, {
            method: 'POST',
            body: formData,
          })
        : await expoFetch(uploadUrl, {
            method: 'POST',
            body: formData,
          });

    // Step 6: Read Cloudinary's response.
    const result = await response.json();

    console.log('CLOUDINARY STATUS:', response.status);
    console.log('CLOUDINARY RESPONSE:', result);

    // Step 7: Check whether the upload succeeded.
    if (!response.ok || !result.secure_url) {
      throw new Error(
        result?.error?.message ||
        'Cloudinary could not upload the business photo.'
      );
    }

    // Step 8: Return the online image URL.
    console.log('BUSINESS IMAGE URL:', result.secure_url);

    return result.secure_url as string;

  } catch (error) {
    console.log('BUSINESS IMAGE UPLOAD ERROR:', error);
    throw error;
  }
};

  // ========================================
  // CHANGE PROFILE PICTURE
  // ========================================

  const handleChangeProfilePicture = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Login required', 'Please log in before changing your profile picture.');
      setScreen('login');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo permission required', 'Please allow eKasi Connect to access your photos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets?.length) return;

      setIsSubmitting(true);
      const imageUrl = await uploadBusinessImage(result.assets[0].uri);

      // Update Firebase Authentication and the matching Firestore profile.
      await updateProfile(currentUser, { photoURL: imageUrl });
      await updateDoc(doc(db, 'users', currentUser.uid), {
        profileImageUrl: imageUrl,
      });

      setProfileImageUrl(imageUrl);
      Alert.alert('Profile picture updated', 'Your new profile picture is now saved.');
    } catch (error: any) {
      console.log('PROFILE IMAGE UPDATE ERROR:', error);
      Alert.alert('Profile picture update failed', error?.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ========================================
  // FORGOT PASSWORD
  // ========================================

  const handleForgotPassword = async () => {
    const address = forgotPasswordEmail.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!emailPattern.test(address)) {
      Alert.alert('Invalid email', 'Enter the valid email address linked to your account.');
      return;
    }

    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, address);
      Alert.alert('Password reset email sent', 'Check your inbox and follow the link to create a new password.');
      setLoginEmail(address);
      setForgotPasswordEmail('');
      setScreen('login');
    } catch (error: any) {
      console.log('PASSWORD RESET ERROR:', error);
      let message = 'We could not send the password reset email. Please try again.';
      if (error?.code === 'auth/invalid-email') message = 'Please enter a valid email address.';
      else if (error?.code === 'auth/user-not-found') message = 'No account was found with that email address.';
      else if (error?.code === 'auth/network-request-failed') message = 'Check your internet connection and try again.';
      Alert.alert('Password reset failed', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ADD BUSINESS ADVERTISEMENT
  // ========================================

  
const handleAddBusiness = async () => {
  // Prevent multiple submissions while an advertisement is being saved.
  if (isSubmitting) return;

  // This helper displays messages in both the browser and Android.
  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  // Store the logged-in user so we can safely use their UID.
  const user = auth.currentUser;

  // 1. Check whether the user is logged in.
  if (!user) {
    showMessage(
      'Login required',
      'Please log in before advertising your business.'
    );

    setScreen('login');
    return;
  }

  // 2. Only Business Owners can advertise.
  if (profileRole !== 'business_owner') {
    showMessage(
      'Business Owner account required',
      'Only registered Business Owners can advertise.'
    );

    return;
  }

  // 3. Check that all required business details have been entered.
  if (
    !businessName.trim() ||
    !businessCategory.trim() ||
    !businessDescription.trim() ||
    !businessLocation.trim() ||
    !businessPhone.trim()
  ) {
    showMessage(
      'Missing information',
      'Please complete all business details before submitting.'
    );

    return;
  }

  // 4. Validate the South African contact number.
  // Remove spaces, brackets, hyphens and the plus sign.
  const phoneDigits = businessPhone.replace(/\D/g, '');

  // Accept 10-digit local numbers or 11-digit numbers starting with 27.
  const phonePattern = /^(0[1-9]\d{8}|27[1-9]\d{8})$/;

  if (!phonePattern.test(phoneDigits)) {
    showMessage(
      'Invalid contact number',
      'Please enter a valid South African number, for example 0791234567 or +27791234567.'
    );

    return;
  }

  // 5. A business photo is compulsory.
  if (!selectedImageUri) {
    showMessage(
      'Business photo required',
      'Please choose a photo for your business advertisement.'
    );

    return;
  }

  // Start the submission process.
  setIsSubmitting(true);

  try {
    // Upload the selected photo to Cloudinary.
    // The returned URL will be saved in Firestore.
    const imageUrl = await uploadBusinessImage(selectedImageUri);

    // Save the advertisement in the businesses collection.
    await addDoc(collection(db, 'businesses'), {
      ownerUid: user.uid,
      businessName: businessName.trim(),
      category: businessCategory.trim(),
      description: businessDescription.trim(),
      location: businessLocation.trim(),
      phone: businessPhone.trim(),
      imageUrl,
      createdAt: serverTimestamp(),
    });

    // Clear the form after a successful submission.
    setBusinessName('');
    setBusinessCategory('');
    setBusinessDescription('');
    setBusinessLocation('');
    setBusinessPhone('');
    setSelectedImageUri(null);

    // Show the success message.
    showMessage(
      'Advertisement submitted',
      'Your business advertisement has been published successfully.'
    );

    // Return to the Businesses directory and reload the listings.
    await openBusinesses();

  } catch (error: any) {
    // Log the actual error to help us troubleshoot Firebase or Cloudinary.
    console.log('BUSINESS ADVERTISEMENT ERROR:', error);

    showMessage(
      'Advertisement failed',
      error?.message || 'We could not submit your advertisement. Please try again.'
    );

  } finally {
    // Re-enable the button whether submission succeeds or fails.
    setIsSubmitting(false);
  }
};

  // ========================================
  // LOAD JOB ADVERTISEMENTS
  // ========================================

  const loadJobs = async () => {
    setIsLoadingJobs(true);
    try {
      const jobSnapshot = await getDocs(collection(db, 'jobs'));
      const jobList: JobListing[] = jobSnapshot.docs.map((jobDocument) => {
        const data = jobDocument.data();
        return {
          id: jobDocument.id,
          ownerUid: data.ownerUid || '',
          jobTitle: data.jobTitle || '',
          companyName: data.companyName || '',
          description: data.description || '',
          location: data.location || '',
          employmentType: data.employmentType || '',
          salary: data.salary || '',
          applicationPhone: data.applicationPhone || '',
          applicationEmail: data.applicationEmail || '',
        };
      });
      // Keep the list in a predictable alphabetical order by job title.
      jobList.sort((a, b) => a.jobTitle.localeCompare(b.jobTitle));
      setJobs(jobList);
    } catch (error) {
      console.log('LOAD JOBS ERROR:', error);
      Alert.alert('Unable to load jobs', 'Please check your connection and try again.');
    } finally {
      setIsLoadingJobs(false);
    }
  };

  const openJobs = async () => {
    setShowMyJobsOnly(false);
    setScreen('jobs');
    await loadJobs();
  };

  const openMyJobs = async () => {
    setShowMyJobsOnly(true);
    setScreen('jobs');
    await loadJobs();
  };

  const resetJobForm = () => {
    setEditingJobId(null);
    setJobTitle('');
    setJobCompanyName('');
    setJobDescription('');
    setJobLocation('');
    setJobEmploymentType('Full-time');
    setJobSalary('');
    setJobApplicationPhone('');
    setJobApplicationEmail('');
  };

  const openNewJobForm = () => {
    resetJobForm();
    setScreen('addJob');
  };

  const openEditJobForm = (job: JobListing) => {
    setEditingJobId(job.id);
    setJobTitle(job.jobTitle);
    setJobCompanyName(job.companyName);
    setJobDescription(job.description);
    setJobLocation(job.location);
    setJobEmploymentType(job.employmentType);
    setJobSalary(job.salary);
    setJobApplicationPhone(job.applicationPhone);
    setJobApplicationEmail(job.applicationEmail);
    setScreen('addJob');
  };

  // Create a new job or update the selected owner's existing job.
  
const handleSaveJob = async () => {
  if (isSubmitting) return;

  // Display messages correctly in Chrome and on mobile.
  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const user = auth.currentUser;

  // Check whether the user is logged in.
  if (!user) {
    showMessage('Login required', 'Please log in before posting a job.');
    setScreen('login');
    return;
  }

  // Only Business Owners can post jobs.
  if (profileRole !== 'business_owner') {
    showMessage(
      'Business Owner account required',
      'Only Business Owners can post job advertisements.'
    );
    return;
  }

  // Check that all required fields are completed.
  if (
    !jobTitle.trim() ||
    !jobCompanyName.trim() ||
    !jobDescription.trim() ||
    !jobLocation.trim() ||
    !jobEmploymentType.trim() ||
    !jobSalary.trim() ||
    !jobApplicationPhone.trim() ||
    !jobApplicationEmail.trim()
  ) {
    showMessage(
      'Missing information',
      'Please complete all job advertisement fields.'
    );
    return;
  }

  // Validate the South African phone number.
  const phoneDigits = jobApplicationPhone.replace(/\D/g, '');
  const phonePattern = /^(0[1-9]\d{8}|27[1-9]\d{8})$/;

  if (!phonePattern.test(phoneDigits)) {
    showMessage(
      'Invalid phone number',
      'Enter a valid South African number, for example 0791234567 or +27791234567.'
    );
    return;
  }

  // Validate the application email.
  const email = jobApplicationEmail.trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailPattern.test(email)) {
    showMessage(
      'Invalid email address',
      'Please enter a valid application email address.'
    );
    return;
  }

  // Accept a positive salary or the word Negotiable.
  const salaryValue = jobSalary.trim();
  const normalizedSalary = salaryValue.replace(/[R,\s]/gi, '');
  const salaryIsNegotiable = salaryValue.toLowerCase() === 'negotiable';
  const salaryIsValid =
    normalizedSalary !== '' &&
    Number.isFinite(Number(normalizedSalary)) &&
    Number(normalizedSalary) > 0;

  if (!salaryIsNegotiable && !salaryIsValid) {
    showMessage(
      'Invalid salary',
      'Enter a positive salary amount, for example R8000, or enter Negotiable.'
    );
    return;
  }

  // Start saving only after validation succeeds.
  setIsSubmitting(true);

  try {
    const jobData = {
      jobTitle: jobTitle.trim(),
      companyName: jobCompanyName.trim(),
      description: jobDescription.trim(),
      location: jobLocation.trim(),
      employmentType: jobEmploymentType.trim(),
      salary: salaryValue,
      applicationPhone: jobApplicationPhone.trim(),
      applicationEmail: email,
    };

    // Update an existing job.
    if (editingJobId) {
      await updateDoc(doc(db, 'jobs', editingJobId), jobData);
      showMessage('Job updated', 'Your job advertisement has been updated.');
    } else {
      // Publish a new job.
      await addDoc(collection(db, 'jobs'), {
        ownerUid: user.uid,
        ...jobData,
        createdAt: serverTimestamp(),
      });

      showMessage(
        'Job published',
        'Your job advertisement is now available to the community.'
      );
    }

    // Reset the form and return to the jobs list.
    resetJobForm();
    setShowMyJobsOnly(false);
    setScreen('jobs');
    await loadJobs();

  } catch (error: any) {
    console.log('SAVE JOB ERROR:', error);
    showMessage(
      'Job advertisement error',
      error?.message || 'We could not save this job. Please try again.'
    );
  } finally {
    setIsSubmitting(false);
  }
};

  
const handleDeleteJob = (job: JobListing) => {
  // Make sure the user is logged in.
  const user = auth.currentUser;

  if (!user) {
    if (Platform.OS === 'web') {
      window.alert('Please log in before deleting a job.');
    } else {
      Alert.alert('Login required', 'Please log in before deleting a job.');
    }
    return;
  }

  // Only the owner of the job can delete it.
  if (job.ownerUid !== user.uid || profileRole !== 'business_owner') {
    if (Platform.OS === 'web') {
      window.alert('You are not authorised to delete this job.');
    } else {
      Alert.alert('Access denied', 'You are not authorised to delete this job.');
    }
    return;
  }

  // This function performs the actual Firestore deletion.
  const deleteJobNow = async () => {
    try {
      await deleteDoc(doc(db, 'jobs', job.id));

      // Remove the deleted job from the displayed list.
      setJobs((currentJobs) =>
        currentJobs.filter((item) => item.id !== job.id)
      );

      // Clear selected job if it was the one deleted.
      if (selectedJob?.id === job.id) {
        setSelectedJob(null);
      }

      // Return to the jobs list if necessary.
      if (screen === 'jobDetails') {
        setScreen('jobs');
      }

      // Show success message.
      if (Platform.OS === 'web') {
        window.alert('Your job advertisement has been deleted.');
      } else {
        Alert.alert('Job deleted', 'Your job advertisement has been removed.');
      }

    } catch (error: any) {
      console.log('DELETE JOB ERROR:', error);

      const errorMessage =
        error?.message || 'We could not delete this job.';

      if (Platform.OS === 'web') {
        window.alert(`Delete failed\n\n${errorMessage}`);
      } else {
        Alert.alert('Delete failed', errorMessage);
      }
    }
  };

  // Use browser confirmation on web.
  if (Platform.OS === 'web') {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${job.jobTitle}"?`
    );

    if (confirmed) {
      void deleteJobNow();
    }

    return;
  }

  // Use the native confirmation dialog on Android and iOS.
  Alert.alert(
    'Delete job',
    `Are you sure you want to delete "${job.jobTitle}"?`,
    [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteJobNow();
        },
      },
    ]
  );
};


  // ========================================
  // ADVERTISING PACKAGE NAVIGATION
  // ========================================

  const openAdvertisingPackages = () => {
    if (!auth.currentUser) {
      Alert.alert('Login required', 'Please log in as a Business Owner to view advertising packages.');
      setScreen('login');
      return;
    }
    if (profileRole !== 'business_owner') {
      Alert.alert('Business Owner account required', 'Advertising packages are available to Business Owners and employers.');
      return;
    }
    setScreen('packages');
  };

  const openPackageDetails = (packageId: AdvertisingPackage['id']) => {
    setSelectedPackageId(packageId);
    setScreen('packageDetails');
  };

  const confirmPackageSelection = async () => {
    if (!selectedPackageId || isSavingPackage) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert('Login required', 'Please log in before selecting an advertising package.');
      setScreen('login');
      return;
    }

    if (profileRole !== 'business_owner') {
      Alert.alert('Business Owner account required', 'Only Business Owners can select advertising packages.');
      return;
    }

    const selectedPackage = advertisingPackages.find((item) => item.id === selectedPackageId);
    if (!selectedPackage) return;

    setIsSavingPackage(true);
    try {
      // A batch saves the current subscription and its history record together.
      // If either write fails, neither write is committed.
      const batch = writeBatch(db);
      const subscriptionRef = doc(db, 'subscriptions', currentUser.uid);
      const historyRef = doc(collection(db, 'subscriptionHistory'));

      // Keep one current subscription document per user.
      batch.set(
        subscriptionRef,
        {
          userId: currentUser.uid,
          userName: currentUser.displayName || '',
          userEmail: currentUser.email || '',
          packageId: selectedPackage.id,
          packageName: selectedPackage.name,
          monthlyPrice: selectedPackage.price,
          billingCycle: 'monthly',
          paymentStatus: 'pending',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Add a new immutable history record for every package selection.
      batch.set(historyRef, {
        userId: currentUser.uid,
        userName: currentUser.displayName || '',
        userEmail: currentUser.email || '',
        packageId: selectedPackage.id,
        packageName: selectedPackage.name,
        monthlyPrice: selectedPackage.price,
        billingCycle: 'monthly',
        paymentStatus: 'pending',
        createdAt: serverTimestamp(),
      });

      await batch.commit();

      setActivePackageId(selectedPackage.id);
      setScreen('mySubscription');
      Alert.alert(
        'Package saved',
        'Your current package and subscription history have been saved. Payment is still pending and no payment has been taken.'
      );
    } catch (error: any) {
      console.log('SAVE SUBSCRIPTION HISTORY ERROR:', error);
      let message = 'We could not save your package and history. Please try again.';
      if (error?.code === 'permission-denied') {
        message = 'Firestore denied permission. Check the subscriptions and subscriptionHistory security rules.';
      }
      Alert.alert('Could not save package', message);
    } finally {
      setIsSavingPackage(false);
    }
  };

  // ========================================
  // ADMIN ANALYTICS DASHBOARD
  // ========================================

  // Only the account whose Firestore role is exactly 'admin' can open this screen.
  const openAnalyticsDashboard = async () => {
    if (!auth.currentUser || profileRole !== 'admin') {
      Alert.alert('Access denied', 'Only an administrator can open the Analytics Dashboard.');
      setScreen('home');
      return;
    }

    setScreen('analytics');
    setIsLoadingAnalytics(true);

    try {
      // Load the collections used by the dashboard.
      const [usersSnapshot, businessesSnapshot, jobsSnapshot, projectsSnapshot, servicesSnapshot] =
        await Promise.all([
          getDocs(collection(db, 'users')),
          getDocs(collection(db, 'businesses')),
          getDocs(collection(db, 'jobs')),
          getDocs(collection(db, 'projects')),
          getDocs(collection(db, 'services')),
        ]);

      // Update the five headline totals.
      setAnalytics({
        users: usersSnapshot.size,
        businesses: businessesSnapshot.size,
        jobs: jobsSnapshot.size,
        projects: projectsSnapshot.size,
        services: servicesSnapshot.size,
      });

      // Count user accounts by their saved Firestore role.
      const roleCounts = {
        community_member: 0,
        business_owner: 0,
        admin: 0,
      };

      usersSnapshot.forEach((userDocument) => {
        const role = userDocument.data().role;
        if (role === 'community_member') roleCounts.community_member += 1;
        if (role === 'business_owner') roleCounts.business_owner += 1;
        if (role === 'admin') roleCounts.admin += 1;
      });

      setUserRoleChartData([
        {
          name: 'Community members',
          population: roleCounts.community_member,
          color: '#FF7900',
          legendFontColor: '#465161',
          legendFontSize: 11,
        },
        {
          name: 'Business owners',
          population: roleCounts.business_owner,
          color: '#002B5C',
          legendFontColor: '#465161',
          legendFontSize: 11,
        },
        {
          name: 'Administrators',
          population: roleCounts.admin,
          color: '#21A179',
          legendFontColor: '#465161',
          legendFontSize: 11,
        },
      ]);

      // Count documents with valid createdAt timestamps in the last six months.
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
      const monthCounts = [0, 0, 0, 0, 0, 0];

      const allSnapshots = [
        usersSnapshot,
        businessesSnapshot,
        jobsSnapshot,
        projectsSnapshot,
        servicesSnapshot,
      ];

      allSnapshots.forEach((snapshot) => {
        snapshot.forEach((documentSnapshot) => {
          const createdAt = documentSnapshot.data().createdAt;
          let createdDate: Date | null = null;

          if (createdAt && typeof createdAt.toDate === 'function') {
            createdDate = createdAt.toDate();
          } else if (createdAt instanceof Date) {
            createdDate = createdAt;
          }

          if (createdDate && createdDate >= monthStart && createdDate <= now) {
            const monthIndex =
              (createdDate.getFullYear() - monthStart.getFullYear()) * 12 +
              (createdDate.getMonth() - monthStart.getMonth());

            if (monthIndex >= 0 && monthIndex < 6) {
              monthCounts[monthIndex] += 1;
            }
          }
        });
      });

      const monthLabels = Array.from({ length: 6 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
        return date.toLocaleString('en-ZA', { month: 'short' });
      });

      setMonthlyActivity({
        labels: monthLabels,
        datasets: [{ data: monthCounts }],
      });
    } catch (error: any) {
      console.log('LOAD ANALYTICS ERROR:', error);
      Alert.alert(
        'Analytics unavailable',
        error?.code === 'permission-denied'
          ? 'Firestore denied access. Please check the administrator read permission for the users collection.'
          : 'We could not load the dashboard. Please try again.'
      );
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  // ========================================
  // LOG OUT
  // ========================================

  const handleLogout = async () => {
    try {
      await signOut(auth);

      setProfileRole('community_member');
      setProfilePhone('');
      setProfileImageUrl(null);
      setActivePackageId(null);
      setSelectedPackageId(null);
      setLoginEmail('');
      setLoginPassword('');

      setScreen('welcome');

    } catch (error) {
      Alert.alert(
        'Logout failed',
        'Please try again.'
      );
    }
  };

  // ========================================
  // HOME SCREEN CATEGORY ACTION
  // ========================================

  const openCategory = (category: string) => {
    Alert.alert(
      category,
      `The ${category} section is our next development feature.`
    );
  };

  // ========================================
  // SEARCH FUNCTION
  // ========================================

  const handleSearch = () => {
    Alert.alert(
      'Search',
      'Search functionality is available in the Businesses section.'
    );
  };

  // ========================================
  // MAIN APP INTERFACE
  // ========================================

  
  return (
  <SafeAreaProvider>
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >

        {/* ================================== */}
        {/* SPLASH SCREEN */}
        {/* ================================== */}

        {screen === 'splash' && (
          <View style={styles.splashContainer}>
            {/* Decorative navy glow shapes add depth without needing extra image assets. */}
            <View pointerEvents="none" style={styles.splashGlowTop} />
            <View pointerEvents="none" style={styles.splashGlowBottom} />

            <View style={styles.splashContent}>
              {/* The original project logo is kept intact and is not stretched. */}
              <View style={styles.splashLogoCard}>
                <Image
                  source={require('./assets/eKasi Connect Community Logo.png')}
                  style={styles.logo}
                  resizeMode="contain"
                  accessibilityLabel="eKasi Connect — Empowering Our Communities"
                />
              </View>

              {/* A simple township-inspired skyline made from native React Native shapes. */}
              <View style={styles.splashTownshipScene} accessibilityLabel="Township-inspired community illustration">
                <View style={styles.splashSun} />
                <View style={[styles.splashBuilding, styles.splashBuildingOne]}>
                  <View style={styles.splashRoofOne} />
                  <View style={styles.splashWindowRow}>
                    <View style={styles.splashWindow} />
                    <View style={styles.splashWindow} />
                  </View>
                  <View style={styles.splashDoor} />
                </View>
                <View style={[styles.splashBuilding, styles.splashBuildingTwo]}>
                  <View style={styles.splashRoofTwo} />
                  <View style={styles.splashWindowRow}>
                    <View style={styles.splashWindow} />
                    <View style={styles.splashWindow} />
                    <View style={styles.splashWindow} />
                  </View>
                  <View style={styles.splashDoor} />
                </View>
                <View style={[styles.splashBuilding, styles.splashBuildingThree]}>
                  <View style={styles.splashRoofThree} />
                  <View style={styles.splashWindowRow}>
                    <View style={styles.splashWindow} />
                    <View style={styles.splashWindow} />
                  </View>
                  <View style={styles.splashDoor} />
                </View>
                <View style={styles.splashGroundLine} />
                <View style={styles.splashOrangeWave} />
              </View>

              <View style={styles.splashTag}>
                <View style={styles.splashTagDot} />
                <Text style={styles.splashTagText}>COMMUNITY  •  OPPORTUNITY  •  GROWTH</Text>
              </View>

              <Text style={styles.splashHeadline}>
                Your Community,
                <Text style={styles.splashHeadlineAccent}> Connected.</Text>
              </Text>
              <Text style={styles.splashDescription}>
                Discover local businesses, find opportunities and grow together.
              </Text>

              <View style={styles.splashPagination} accessibilityLabel="Welcome screen, first of three">
                <View style={styles.splashDotActive} />
                <View style={styles.splashDot} />
                <View style={styles.splashDot} />
              </View>

              <Pressable
                style={styles.splashGetStarted}
                onPress={() => setScreen('welcome')}
                accessibilityRole="button"
                accessibilityHint="Opens the eKasi Connect welcome screen"
              >
                <Text style={styles.splashGetStartedText}>Get Started</Text>
                <Text style={styles.splashGetStartedArrow}>→</Text>
              </Pressable>

              <Text style={styles.splashFooter}>EMPOWERING OUR COMMUNITIES</Text>
            </View>
          </View>
        )}

        {/* ================================== */}
        {/* WELCOME SCREEN */}
        {/* ================================== */}

        {screen === 'welcome' && (
          <ScrollView
            style={styles.welcomeScroll}
            contentContainerStyle={styles.welcomeScrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Hero section: keep the established navy, orange and white brand. */}
            <View style={styles.welcomeHero}>
              <Image
                source={require('./assets/eKasi Connect Community Logo.png')}
                style={styles.welcomeLogo}
                resizeMode="contain"
              />
              <View style={styles.welcomeOrangeRule} />
              <Text style={styles.welcomeTitle}>
                Welcome to your community
              </Text>
              <Text style={styles.welcomeSubtitle}>
                Discover opportunities, connect with local businesses and grow together.
              </Text>
            </View>

            {/* Feature cards introduce the four main areas of the platform. */}
            <View style={styles.welcomeFeaturesSection}>
              <Text style={styles.welcomeFeaturesHeading}>
                What would you like to discover?
              </Text>
              <View style={styles.welcomeFeatureGrid}>
                <View style={styles.welcomeFeatureCard}>
                  <Text style={styles.welcomeFeatureIcon}>🏪</Text>
                  <Text style={styles.welcomeFeatureTitle}>Local Businesses</Text>
                  <Text style={styles.welcomeFeatureDescription}>
                    Explore and support businesses near you.
                  </Text>
                </View>
                <View style={styles.welcomeFeatureCard}>
                  <Text style={styles.welcomeFeatureIcon}>💼</Text>
                  <Text style={styles.welcomeFeatureTitle}>Job Opportunities</Text>
                  <Text style={styles.welcomeFeatureDescription}>
                    Find jobs and career opportunities.
                  </Text>
                </View>
                <View style={styles.welcomeFeatureCard}>
                  <Text style={styles.welcomeFeatureIcon}>🤝</Text>
                  <Text style={styles.welcomeFeatureTitle}>Community Projects</Text>
                  <Text style={styles.welcomeFeatureDescription}>
                    Discover and support local initiatives.
                  </Text>
                </View>
                <View style={styles.welcomeFeatureCard}>
                  <Text style={styles.welcomeFeatureIcon}>🛠️</Text>
                  <Text style={styles.welcomeFeatureTitle}>Local Services</Text>
                  <Text style={styles.welcomeFeatureDescription}>
                    Find services in your area.
                  </Text>
                </View>
              </View>
            </View>

            {/* Clear calls to action lead to the existing registration and login screens. */}
            <View style={styles.welcomeActions}>
              <Pressable
                style={styles.welcomeCreateButton}
                onPress={() => setScreen('register')}
              >
                <Text style={styles.welcomeCreateButtonText}>
                  Create Your Account
                </Text>
              </Pressable>
              <Pressable
                style={styles.welcomeLoginButton}
                onPress={() => setScreen('login')}
              >
                <Text style={styles.welcomeLoginText}>
                  Already have an account? <Text style={styles.welcomeLoginAccent}>Log In</Text>
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        )}

        {/* ================================== */}
        {/* REGISTRATION SCREEN */}
        {/* ================================== */}

        {screen === 'register' && (
          <ScrollView
            contentContainerStyle={styles.formContainer}
            keyboardShouldPersistTaps="handled"
          >

            <Text style={styles.formTitle}>
              Create Account
            </Text>

            <Text style={styles.formSubtitle}>
              Join the eKasi Connect community.
            </Text>

            <AppInput
              label="Full Name"
              placeholder="Enter your full name"
              value={fullName}
              onChangeText={setFullName}
            />

            <AppInput
              label="Email Address"
              placeholder="Enter your email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
            />

            <AppInput
              label="Phone Number"
              placeholder="Enter your phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />

            <AppInput
              label="Password"
              placeholder="Create a password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />
            <Text style={styles.passwordHint}>
              Use at least 10 characters with uppercase and lowercase letters, a number and a special character.
            </Text>

            <AppInput
              label="Confirm Password"
              placeholder="Confirm your password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />

            <Text style={styles.inputLabel}>
              Choose Account Type
            </Text>

            <Pressable
              style={[
                styles.roleOption,
                selectedRole === 'community_member' &&
                  styles.roleOptionSelected,
              ]}
              onPress={() => setSelectedRole('community_member')}
            >

              <View style={styles.roleTextContainer}>
                <Text style={styles.roleTitle}>
                  Community Member
                </Text>

                <Text style={styles.roleDescription}>
                  Discover businesses and community opportunities.
                </Text>
              </View>

              <Text style={styles.radio}>
                {selectedRole === 'community_member' ? '●' : '○'}
              </Text>

            </Pressable>

            <Pressable
              style={[
                styles.roleOption,
                selectedRole === 'business_owner' &&
                  styles.roleOptionSelected,
              ]}
              onPress={() => setSelectedRole('business_owner')}
            >

              <View style={styles.roleTextContainer}>
                <Text style={styles.roleTitle}>
                  Business Owner
                </Text>

                <Text style={styles.roleDescription}>
                  Advertise your business to the community.
                </Text>
              </View>

              <Text style={styles.radio}>
                {selectedRole === 'business_owner' ? '●' : '○'}
              </Text>

            </Pressable>

            <AppButton
              title={isSubmitting ? 'Creating Account...' : 'Register'}
              onPress={handleRegister}
              disabled={isSubmitting}
            />

            <Pressable onPress={() => setScreen('login')}>
              <Text style={styles.linkText}>
                Already registered? Login
              </Text>
            </Pressable>

          </ScrollView>
        )}

        {/* ================================== */}
        {/* LOGIN SCREEN */}
        {/* ================================== */}

        {screen === 'login' && (
          <ScrollView
            contentContainerStyle={styles.formContainer}
            keyboardShouldPersistTaps="handled"
          >

            <Text style={styles.formTitle}>
              Login
            </Text>

            <Text style={styles.formSubtitle}>
              Welcome back to eKasi Connect.
            </Text>

            <AppInput
              label="Email Address"
              placeholder="Enter your email"
              value={loginEmail}
              onChangeText={setLoginEmail}
              keyboardType="email-address"
            />

            <AppInput
              label="Password"
              placeholder="Enter your password"
              value={loginPassword}
              onChangeText={setLoginPassword}
              secureTextEntry
            />

            <AppButton
              title={isSubmitting ? 'Logging in...' : 'Login'}
              onPress={handleLogin}
              disabled={isSubmitting}
            />

            <Pressable
              onPress={() => {
                setForgotPasswordEmail(loginEmail);
                setScreen('forgotPassword');
              }}
            >
              <Text style={styles.linkText}>Forgot Password?</Text>
            </Pressable>

            <Pressable onPress={() => setScreen('register')}>
              <Text style={styles.linkText}>
                Create a new account
              </Text>
            </Pressable>

          </ScrollView>
        )}

        {/* ================================== */}
        {/* FORGOT PASSWORD SCREEN */}
        {/* ================================== */}

        {screen === 'forgotPassword' && (
          <ScrollView contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled">
            <Text style={styles.formTitle}>Reset Password</Text>
            <Text style={styles.formSubtitle}>Enter the email address registered with eKasi Connect. We will send you a secure password-reset link.</Text>
            <AppInput
              label="Email Address"
              placeholder="Enter your registered email"
              value={forgotPasswordEmail}
              onChangeText={setForgotPasswordEmail}
              keyboardType="email-address"
            />
            <AppButton
              title={isSubmitting ? 'Sending...' : 'Send Reset Link'}
              onPress={handleForgotPassword}
              disabled={isSubmitting}
            />
            <Pressable onPress={() => setScreen('login')}>
              <Text style={styles.linkText}>← Back to Login</Text>
            </Pressable>
          </ScrollView>
        )}

        {/* ================================== */}
        {/* HOME SCREEN */}
        {/* ================================== */}

        {screen === 'home' && (
          <View style={styles.pageContainer}>

            <ScrollView showsVerticalScrollIndicator={false}>

              <View style={styles.homeHeader}>

                <View>
                  <Text style={styles.greeting}>
                    Welcome to
                  </Text>

                  <Text style={styles.brandName}>
                    eKasi Connect
                  </Text>

                  <Text style={styles.homeSlogan}>
                    Empowering Our Communities
                  </Text>
                </View>

                <View style={styles.profileCircle}>
                  {profileImageUrl || auth.currentUser?.photoURL ? (
                    <Image
                      source={{ uri: profileImageUrl || auth.currentUser?.photoURL || '' }}
                      style={styles.homeProfileImage}
                    />
                  ) : (
                    <Text style={styles.profileInitial}>
                      {auth.currentUser?.displayName?.charAt(0).toUpperCase() || 'U'}
                    </Text>
                  )}
                </View>

              </View>

              {profileRole === 'admin' && (
                <View style={styles.adminHomeShortcut}>
                  <Text style={styles.adminShortcutTitle}>ADMINISTRATION</Text>
                  <Text style={styles.adminShortcutDescription}>
                    Monitor users, businesses, jobs, projects and services.
                  </Text>
                  <AppButton
                    title="Open Analytics Dashboard"
                    onPress={openAnalyticsDashboard}
                  />
                </View>
              )}

              <View style={styles.sectionHeading}>
                <Text style={styles.sectionTitle}>
                  Explore Your Community
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Discover opportunities around you.
                </Text>
              </View>

              <View style={styles.categoryGrid}>

                <Pressable
                  style={styles.categoryCard}
                  onPress={openBusinesses}
                >
                  <Text style={styles.categoryIcon}>🏪</Text>

                  <Text style={styles.categoryTitle}>
                    Businesses
                  </Text>

                  <Text style={styles.categoryDescription}>
                    Discover local businesses and services.
                  </Text>

                  <Text style={styles.exploreText}>
                    Explore →
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.categoryCard}
                  onPress={openJobs}
                >
                  <Text style={styles.categoryIcon}>💼</Text>

                  <Text style={styles.categoryTitle}>
                    Jobs
                  </Text>

                  <Text style={styles.categoryDescription}>
                    Find employment opportunities.
                  </Text>

                  <Text style={styles.exploreText}>
                    Explore →
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.categoryCard}
                  onPress={() => setScreen('projects')}
                >
                  <Text style={styles.categoryIcon}>🏗️</Text>

                  <Text style={styles.categoryTitle}>
                    Projects
                  </Text>

                  <Text style={styles.categoryDescription}>
                    Discover community projects.
                  </Text>

                  <Text style={styles.exploreText}>
                    Explore →
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.categoryCard}
                  onPress={() => setScreen('services')}
                >
                  <Text style={styles.categoryIcon}>🛠️</Text>

                  <Text style={styles.categoryTitle}>
                    Services
                  </Text>

                  <Text style={styles.categoryDescription}>
                    Find services offered near you.
                  </Text>

                  <Text style={styles.exploreText}>
                    Explore →
                  </Text>
                </Pressable>

              </View>

              <View style={styles.featuredCard}>

                <Text style={styles.featuredLabel}>
                  OUR COMMUNITY
                </Text>

                <Text style={styles.featuredTitle}>
                  Together We Grow
                </Text>

                <Text style={styles.featuredDescription}>
                  Supporting local businesses and connecting
                  people with opportunities.
                </Text>

                <Pressable
                  style={styles.featuredButton}
                  onPress={openBusinesses}
                >
                  <Text style={styles.featuredButtonText}>
                    Explore Businesses
                  </Text>
                </Pressable>

              </View>

            </ScrollView>

            <View style={styles.bottomNavigation}>

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.navActive}>⌂{'\n'}Home</Text>
              </Pressable>

              <Pressable onPress={openBusinesses}>
                <Text style={styles.navText}>▣{'\n'}Businesses</Text>
              </Pressable>

              <Pressable onPress={openJobs}>
                <Text style={styles.navText}>▤{'\n'}Jobs</Text>
              </Pressable>

           <Pressable onPress={() => setScreen('projects')}>
                <Text style={styles.navText}>⌂{'\n'}Projects</Text>
              </Pressable>

              <Pressable onPress={() => setScreen('account')}>
                <Text style={styles.navText}>●{'\n'}Account</Text>
              </Pressable>

            </View>

          </View>
        )}

        {/* ================================== */}
        {/* BUSINESSES DIRECTORY */}
        {/* ================================== */}

        {screen === 'businesses' && (
          <View style={styles.pageContainer}>

            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>
                Local Businesses
              </Text>

              <Text style={styles.screenSubtitle}>
                Discover businesses in your community.
              </Text>
            </View>

            <ScrollView
              contentContainerStyle={styles.businessList}
              showsVerticalScrollIndicator={false}
            >

              <Pressable
                style={styles.refreshButton}
                onPress={loadBusinesses}
              >
                <Text style={styles.refreshButtonText}>
                  ↻ Refresh Listings
                </Text>
              </Pressable>

              {profileRole === 'business_owner' && (
                <AppButton
                  title="＋ Advertise Your Business"
                  onPress={() => setScreen('addBusiness')}
                />
              )}

              {isLoadingBusinesses ? (
                <ActivityIndicator
                  size="large"
                  color={ORANGE}
                  style={styles.loadingIndicator}
                />
              ) : businesses.length === 0 ? (

                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>
                    No businesses advertised yet
                  </Text>

                  <Text style={styles.emptyText}>
                    Be the first to advertise your business on eKasi Connect.
                  </Text>
                </View>

              ) : (

                businesses.map((business) => (
                  <View
                    key={business.id}
                    style={styles.businessCard}
                  >

                    {business.imageUrl ? (
                      <Image
                        source={{ uri: business.imageUrl }}
                        style={styles.businessCardImage}
                        resizeMode="cover"
                      />
                    ) : null}

                    <Text style={styles.businessCardCategory}>
                      {business.category || 'LOCAL BUSINESS'}
                    </Text>

                    <Text style={styles.businessCardName}>
                      {business.businessName}
                    </Text>

                    <Text style={styles.businessCardDescription}>
                      {business.description}
                    </Text>

                    <Text style={styles.businessCardDetail}>
                      📍 {business.location}
                    </Text>

                    <Text style={styles.businessCardDetail}>
                      ☎ {business.phone}
                    </Text>

                  </View>
                ))

              )}

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.backLink}>
                  ← Back to Home
                </Text>
              </Pressable>

            </ScrollView>

            <View style={styles.bottomNavigation}>

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.navText}>⌂{'\n'}Home</Text>
              </Pressable>

              <Pressable onPress={openBusinesses}>
                <Text style={styles.navActive}>▣{'\n'}Businesses</Text>
              </Pressable>

              <Pressable onPress={() => setScreen('account')}>
                <Text style={styles.navText}>●{'\n'}Account</Text>
              </Pressable>

            </View>

          </View>
        )}

        {/* ================================== */}
        {/* ADD BUSINESS SCREEN */}
        {/* ================================== */}

        {screen === 'addBusiness' && (
          <ScrollView
            style={styles.pageContainer}
            contentContainerStyle={styles.formContainer}
            keyboardShouldPersistTaps="handled"
          >

            <Text style={styles.formTitle}>
              Advertise Your Business
            </Text>

            <Text style={styles.formSubtitle}>
              Share your business with the community.
            </Text>

            <AppInput
              label="Business Name"
              placeholder="Enter business name"
              value={businessName}
              onChangeText={setBusinessName}
            />

            <AppInput
              label="Business Category"
              placeholder="e.g. Food, Clothing, Beauty"
              value={businessCategory}
              onChangeText={setBusinessCategory}
            />

            <AppInput
              label="Business Description"
              placeholder="Tell people about your business"
              value={businessDescription}
              onChangeText={setBusinessDescription}
              multiline
            />

            <AppInput
              label="Business Location"
              placeholder="Enter your location"
              value={businessLocation}
              onChangeText={setBusinessLocation}
            />

            <AppInput
              label="Contact Number"
              placeholder="Enter business phone number"
              value={businessPhone}
              onChangeText={setBusinessPhone}
              keyboardType="phone-pad"
            />

            {/* Select and preview the photo that will appear in the advert. */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Business Photo</Text>

              <Pressable
                style={styles.choosePhotoButton}
                onPress={handleChooseBusinessImage}
              >
                <Text style={styles.choosePhotoButtonText}>
                  {selectedImageUri ? 'Choose a Different Photo' : 'Choose Business Photo'}
                </Text>
              </Pressable>

              {selectedImageUri ? (
                <Image
                  source={{ uri: selectedImageUri }}
                  style={styles.selectedBusinessImage}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.photoHint}>
                  Choose at least one photo for your advertisement.
                </Text>
              )}
            </View>

            <AppButton
              title={
                isSubmitting
                  ? 'Submitting Advertisement...'
                  : 'Submit Advertisement'
              }
              onPress={handleAddBusiness}
              disabled={isSubmitting}
            />

            <Pressable onPress={() => setScreen('businesses')}>
              <Text style={styles.linkText}>
                Cancel and go back
              </Text>
            </Pressable>

          </ScrollView>
        )}

        {/* ================================== */}
        {/* ACCOUNT SCREEN */}
        {/* ================================== */}

        {/* ======================================== */}
        {/* JOBS DIRECTORY */}
        {/* ======================================== */}

        {screen === 'jobs' && (
          <View style={styles.pageContainer}>
            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>{showMyJobsOnly ? 'My Job Advertisements' : 'Community Jobs'}</Text>
              <Text style={styles.screenSubtitle}>Discover employment opportunities in your community.</Text>
            </View>
            <ScrollView contentContainerStyle={styles.businessList} keyboardShouldPersistTaps="handled">
              <TextInput
                style={styles.jobSearchInput}
                value={jobSearch}
                onChangeText={setJobSearch}
                placeholder="Search by job title, company or location"
                placeholderTextColor="#888888"
              />
              <Pressable style={styles.refreshButton} onPress={loadJobs}>
                <Text style={styles.refreshButtonText}>↻ Refresh Jobs</Text>
              </Pressable>
              {profileRole === 'business_owner' && (
                <>
                  <AppButton title="＋ Post a Job" onPress={openNewJobForm} />
                  <AppButton title={showMyJobsOnly ? 'View All Jobs' : 'My Job Advertisements'} onPress={showMyJobsOnly ? openJobs : openMyJobs} />
                </>
              )}
              {isLoadingJobs ? (
                <ActivityIndicator size="large" color={ORANGE} style={styles.loadingIndicator} />
              ) : (() => {
                const visibleJobs = jobs.filter((job) => {
                  const matchesOwner = !showMyJobsOnly || job.ownerUid === auth.currentUser?.uid;
                  const search = jobSearch.trim().toLowerCase();
                  const matchesSearch = !search || `${job.jobTitle} ${job.companyName} ${job.location}`.toLowerCase().includes(search);
                  return matchesOwner && matchesSearch;
                });
                if (visibleJobs.length === 0) {
                  return (
                    <View style={styles.emptyCard}>
                      <Text style={styles.emptyTitle}>{showMyJobsOnly ? 'You have not posted any jobs yet' : 'No job advertisements found'}</Text>
                      <Text style={styles.emptyText}>{showMyJobsOnly ? 'Post your first vacancy to reach people in your community.' : 'Try another search or check again later.'}</Text>
                    </View>
                  );
                }
                return visibleJobs.map((job) => (
                  <View key={job.id} style={styles.jobCard}>
                    <Text style={styles.jobEmploymentType}>{job.employmentType.toUpperCase()}</Text>
                    <Text style={styles.jobCardTitle}>{job.jobTitle}</Text>
                    <Text style={styles.jobCompany}>{job.companyName}</Text>
                    <Text style={styles.jobCardDetail}>📍 {job.location}</Text>
                    <Text style={styles.jobCardDetail}>💰 {job.salary}</Text>
                    <AppButton title="View Job Details" onPress={() => { setSelectedJob(job); setScreen('jobDetails'); }} />
                    {profileRole === 'business_owner' && job.ownerUid === auth.currentUser?.uid && (
                      <View style={styles.jobActionRow}>
                        <Pressable style={styles.jobEditButton} onPress={() => openEditJobForm(job)}><Text style={styles.jobEditText}>Edit</Text></Pressable>
                        <Pressable style={styles.jobDeleteButton} onPress={() => handleDeleteJob(job)}><Text style={styles.jobDeleteText}>Delete</Text></Pressable>
                      </View>
                    )}
                  </View>
                ));
              })()}
              <Pressable onPress={() => setScreen('home')}><Text style={styles.backLink}>← Back to Home</Text></Pressable>
            </ScrollView>
            <View style={styles.bottomNavigation}>
              <Pressable onPress={() => setScreen('home')}><Text style={styles.navText}>⌂{'\n'}Home</Text></Pressable>
              <Pressable onPress={openBusinesses}><Text style={styles.navText}>▣{'\n'}Businesses</Text></Pressable>
              <Pressable onPress={openJobs}><Text style={styles.navActive}>▤{'\n'}Jobs</Text></Pressable>
              <Pressable onPress={() => setScreen('account')}><Text style={styles.navText}>●{'\n'}Account</Text></Pressable>
            </View>
          </View>
        )}

        {/* ======================================== */}
        {/* ADD OR EDIT JOB SCREEN */}
        {/* ======================================== */}

        {screen === 'addJob' && (
          <ScrollView style={styles.pageContainer} contentContainerStyle={styles.formContainer} keyboardShouldPersistTaps="handled">
            <Text style={styles.formTitle}>{editingJobId ? 'Edit Job Advertisement' : 'Post a Job'}</Text>
            <Text style={styles.formSubtitle}>Share an employment opportunity with your community.</Text>
            <AppInput label="Job Title" placeholder="e.g. Data Administrator" value={jobTitle} onChangeText={setJobTitle} />
            <AppInput label="Company Name" placeholder="Enter company name" value={jobCompanyName} onChangeText={setJobCompanyName} />
            <AppInput label="Job Description" placeholder="Describe the role and requirements" value={jobDescription} onChangeText={setJobDescription} multiline />
            <AppInput label="Location" placeholder="e.g. Tembisa, Gauteng" value={jobLocation} onChangeText={setJobLocation} />
            <AppInput label="Employment Type" placeholder="e.g. Full-time, Part-time, Contract" value={jobEmploymentType} onChangeText={setJobEmploymentType} />
            <AppInput label="Salary / Pay" placeholder="e.g. R8 000 per month or Negotiable" value={jobSalary} onChangeText={setJobSalary} />
            <AppInput label="Application Phone" placeholder="Enter application contact number" value={jobApplicationPhone} onChangeText={setJobApplicationPhone} keyboardType="phone-pad" />
            <AppInput label="Application Email" placeholder="Enter application email" value={jobApplicationEmail} onChangeText={setJobApplicationEmail} keyboardType="email-address" />
            <AppButton title={isSubmitting ? 'Saving Job...' : editingJobId ? 'Save Changes' : 'Publish Job'} onPress={handleSaveJob} disabled={isSubmitting} />
            <Pressable onPress={() => { resetJobForm(); setScreen('jobs'); }}><Text style={styles.linkText}>Cancel and go back</Text></Pressable>
          </ScrollView>
        )}

        {/* ======================================== */}
        {/* JOB DETAILS SCREEN */}
        {/* ======================================== */}

        {screen === 'jobDetails' && selectedJob && (
          <View style={styles.pageContainer}>
            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>Job Details</Text>
              <Text style={styles.screenSubtitle}>Employment opportunity</Text>
            </View>
            <ScrollView contentContainerStyle={styles.accountContent}>
              <View style={styles.jobDetailsCard}>
                <Text style={styles.jobEmploymentType}>{selectedJob.employmentType.toUpperCase()}</Text>
                <Text style={styles.jobDetailsTitle}>{selectedJob.jobTitle}</Text>
                <Text style={styles.jobCompany}>{selectedJob.companyName}</Text>
                <Text style={styles.jobDetailsLabel}>Location</Text>
                <Text style={styles.jobDetailsValue}>{selectedJob.location}</Text>
                <Text style={styles.jobDetailsLabel}>Salary / Pay</Text>
                <Text style={styles.jobDetailsValue}>{selectedJob.salary}</Text>
                <Text style={styles.jobDetailsLabel}>Job Description</Text>
                <Text style={styles.jobDetailsValue}>{selectedJob.description}</Text>
                <Text style={styles.jobDetailsLabel}>How to Apply</Text>
                <Text style={styles.jobDetailsValue}>Phone: {selectedJob.applicationPhone}</Text>
                <Text style={styles.jobDetailsValue}>Email: {selectedJob.applicationEmail}</Text>
              </View>
              {profileRole === 'business_owner' && selectedJob.ownerUid === auth.currentUser?.uid && (
                <>
                  <AppButton title="Edit This Job" onPress={() => openEditJobForm(selectedJob)} />
                  <AppButton title="Delete This Job" onPress={() => handleDeleteJob(selectedJob)} />
                </>
              )}
              <Pressable onPress={() => setScreen('jobs')}><Text style={styles.linkText}>← Back to Jobs</Text></Pressable>
            </ScrollView>
            <View style={styles.bottomNavigation}>
              <Pressable onPress={() => setScreen('home')}><Text style={styles.navText}>⌂{'\n'}Home</Text></Pressable>
              <Pressable onPress={openBusinesses}><Text style={styles.navText}>▣{'\n'}Businesses</Text></Pressable>
              <Pressable onPress={openJobs}><Text style={styles.navActive}>▤{'\n'}Jobs</Text></Pressable>
              <Pressable onPress={() => setScreen('account')}><Text style={styles.navText}>●{'\n'}Account</Text></Pressable>
            </View>
          </View>
        )}

        {/* ======================================== */}
        {/* MONTHLY ADVERTISING PACKAGES */}
        {/* ======================================== */}

        {screen === 'packages' && (
          <View style={styles.pageContainer}>
            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>Advertising Packages</Text>
              <Text style={styles.screenSubtitle}>Choose a monthly plan for your business or job advertisement.</Text>
            </View>
            <ScrollView contentContainerStyle={styles.packageScreenContent}>
              {advertisingPackages.map((item) => (
                <View key={item.id} style={[styles.packageCard, item.id === 'standard' && styles.packageRecommended]}>
                  {item.id === 'standard' && <Text style={styles.packageRecommendedLabel}>POPULAR CHOICE</Text>}
                  <Text style={styles.packageName}>{item.name}</Text>
                  <View style={styles.packagePriceRow}>
                    <Text style={styles.packagePrice}>R{item.price}</Text>
                    <Text style={styles.packagePerMonth}> / month</Text>
                  </View>
                  <Text style={styles.packageDescription}>{item.description}</Text>
                  {item.features.map((feature) => (
                    <Text key={feature} style={styles.packageFeature}>✓  {feature}</Text>
                  ))}
                  <AppButton title="View Package Details" onPress={() => openPackageDetails(item.id)} />
                </View>
              ))}
              <Text style={styles.packageFinePrint}>Payment processing is not available yet. Choosing a package will mark it as Pending Payment only.</Text>
              <Pressable onPress={() => setScreen('account')}><Text style={styles.linkText}>← Back to Account</Text></Pressable>
            </ScrollView>
          </View>
        )}

        {/* ======================================== */}
        {/* PACKAGE DETAILS AND SELECTION */}
        {/* ======================================== */}

        {screen === 'packageDetails' && selectedPackageId && (() => {
          const item = advertisingPackages.find((plan) => plan.id === selectedPackageId);
          if (!item) return null;
          return (
            <View style={styles.pageContainer}>
              <View style={styles.screenHeader}>
                <Text style={styles.screenTitle}>{item.name} Package</Text>
                <Text style={styles.screenSubtitle}>Monthly advertising plan</Text>
              </View>
              <ScrollView contentContainerStyle={styles.packageScreenContent}>
                <View style={styles.packageDetailsCard}>
                  <Text style={styles.packageName}>{item.name}</Text>
                  <View style={styles.packagePriceRow}>
                    <Text style={styles.packagePrice}>R{item.price}</Text>
                    <Text style={styles.packagePerMonth}> / month</Text>
                  </View>
                  <Text style={styles.packageDescription}>{item.description}</Text>
                  <Text style={styles.packageSectionTitle}>What's included</Text>
                  {item.features.map((feature) => <Text key={feature} style={styles.packageFeature}>✓  {feature}</Text>)}
                  <View style={styles.packageNotice}>
                    <Text style={styles.packageNoticeTitle}>Payment not connected yet</Text>
                    <Text style={styles.packageNoticeText}>You can select this package now. It will show as Pending Payment until a payment provider is added and payment is confirmed.</Text>
                  </View>
                  <AppButton title={isSavingPackage ? 'Saving Package...' : `Select ${item.name} Package`} onPress={confirmPackageSelection} disabled={isSavingPackage} />
                </View>
                <Pressable onPress={() => setScreen('packages')}><Text style={styles.linkText}>← Compare other packages</Text></Pressable>
              </ScrollView>
            </View>
          );
        })()}

        {/* ======================================== */}
        {/* MY SUBSCRIPTION */}
        {/* ======================================== */}

        {screen === 'mySubscription' && (
          <View style={styles.pageContainer}>
            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>My Subscription</Text>
              <Text style={styles.screenSubtitle}>View your selected advertising package.</Text>
            </View>
            <ScrollView contentContainerStyle={styles.packageScreenContent}>
              {activePackageId ? (() => {
                const item = advertisingPackages.find((plan) => plan.id === activePackageId);
                if (!item) return null;
                return (
                  <View style={styles.packageDetailsCard}>
                    <Text style={styles.packageSectionTitle}>Selected Package</Text>
                    <Text style={styles.packageName}>{item.name}</Text>
                    <View style={styles.packagePriceRow}>
                      <Text style={styles.packagePrice}>R{item.price}</Text>
                      <Text style={styles.packagePerMonth}> / month</Text>
                    </View>
                    <View style={styles.pendingStatus}><Text style={styles.pendingStatusText}>PENDING PAYMENT</Text></View>
                    <Text style={styles.packageDescription}>Your package is saved to your account, but it is not active because payment has not been integrated or confirmed.</Text>
                    <Text style={styles.packageFeature}>Billing cycle: Monthly</Text>
                    <Text style={styles.packageFeature}>Payment provider: To be added</Text>
                    <AppButton title="Change Package" onPress={() => setScreen('packages')} />
                  </View>
                );
              })() : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyTitle}>No package selected</Text>
                  <Text style={styles.emptyText}>Choose an advertising package to see it here.</Text>
                  <AppButton title="View Packages" onPress={() => setScreen('packages')} />
                </View>
              )}
              <Pressable onPress={() => setScreen('account')}><Text style={styles.linkText}>← Back to Account</Text></Pressable>
            </ScrollView>
          </View>
        )}

        {/* ======================================== */}
        {/* COMMUNITY PROJECTS */}
        {/* ======================================== */}

        {screen === 'projects' && (
          <ProjectsScreen
            profileRole={profileRole}
            profilePhone={profilePhone}
            onBack={() => setScreen('home')}
          />
        )}

        {/* Services has its own component so the existing app screens stay separate. */}
        {screen === 'services' && (
          <ServicesScreen
            profileRole={profileRole}
            profilePhone={profilePhone}
            onBack={() => setScreen('home')}
          />
        )}

        {/* ======================================== */}
        {/* ADMIN ANALYTICS DASHBOARD */}
        {/* ======================================== */}

        {screen === 'analytics' && profileRole === 'admin' && (
          <View style={styles.pageContainer}>
            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>Analytics Dashboard</Text>
              <Text style={styles.screenSubtitle}>
                Overview of the eKasi Connect platform.
              </Text>
            </View>

            <ScrollView contentContainerStyle={styles.analyticsContent}>
              <View style={styles.analyticsIntroCard}>
                <Text style={styles.analyticsIntroTitle}>Platform Overview</Text>
                <Text style={styles.analyticsIntroText}>
                  These figures show the current number of documents in each Firestore collection.
                </Text>
              </View>

              {isLoadingAnalytics ? (
                <ActivityIndicator
                  size="large"
                  color={ORANGE}
                  style={styles.loadingIndicator}
                />
              ) : (
                <View style={styles.analyticsGrid}>
                  <View style={styles.analyticsCard}>
                    <Text style={styles.analyticsIcon}>👥</Text>
                    <Text style={styles.analyticsNumber}>{analytics.users}</Text>
                    <Text style={styles.analyticsLabel}>Registered Users</Text>
                  </View>

                  <View style={styles.analyticsCard}>
                    <Text style={styles.analyticsIcon}>🏪</Text>
                    <Text style={styles.analyticsNumber}>{analytics.businesses}</Text>
                    <Text style={styles.analyticsLabel}>Businesses</Text>
                  </View>

                  <View style={styles.analyticsCard}>
                    <Text style={styles.analyticsIcon}>💼</Text>
                    <Text style={styles.analyticsNumber}>{analytics.jobs}</Text>
                    <Text style={styles.analyticsLabel}>Job Advertisements</Text>
                  </View>

                  <View style={styles.analyticsCard}>
                    <Text style={styles.analyticsIcon}>🏗️</Text>
                    <Text style={styles.analyticsNumber}>{analytics.projects}</Text>
                    <Text style={styles.analyticsLabel}>Community Projects</Text>
                  </View>

                  <View style={styles.analyticsCard}>
                    <Text style={styles.analyticsIcon}>🛠️</Text>
                    <Text style={styles.analyticsNumber}>{analytics.services}</Text>
                    <Text style={styles.analyticsLabel}>Services</Text>
                  </View>
                </View>
              )}

              {!isLoadingAnalytics && (
                <>
                  <View style={styles.analyticsChartCard}>
                    <Text style={styles.analyticsChartTitle}>Platform Listings</Text>
                    <Text style={styles.analyticsChartSubtitle}>
                      Current totals for businesses, jobs, projects and services.
                    </Text>
                    <BarChart
                      data={{
                        labels: ['Businesses', 'Jobs', 'Projects', 'Services'],
                        datasets: [{
                          data: [
                            analytics.businesses,
                            analytics.jobs,
                            analytics.projects,
                            analytics.services,
                          ],
                        }],
                      }}
                      width={310}
                      height={230}
                      yAxisLabel=""
                      yAxisSuffix=""
                      chartConfig={analyticsChartConfig}
                      fromZero
                      showValuesOnTopOfBars
                      style={styles.analyticsChart}
                    />
                  </View>

                  <View style={styles.analyticsChartCard}>
                    <Text style={styles.analyticsChartTitle}>User Distribution</Text>
                    <Text style={styles.analyticsChartSubtitle}>
                      Registered accounts grouped by role.
                    </Text>
                    <PieChart
                      data={userRoleChartData}
                      width={310}
                      height={210}
                      chartConfig={analyticsChartConfig}
                      accessor="population"
                      backgroundColor="transparent"
                      paddingLeft="8"
                      absolute
                    />
                  </View>

                  <View style={styles.analyticsChartCard}>
                    <Text style={styles.analyticsChartTitle}>Monthly Platform Activity</Text>
                    <Text style={styles.analyticsChartSubtitle}>
                      New users and listings created during the last six months.
                    </Text>
                    <LineChart
                      data={monthlyActivity}
                      width={310}
                      height={230}
                      yAxisLabel=""
                      yAxisSuffix=""
                      chartConfig={analyticsChartConfig}
                      bezier
                      fromZero
                      style={styles.analyticsChart}
                    />
                  </View>
                </>
              )}

              <AppButton
                title={isLoadingAnalytics ? 'Refreshing...' : 'Refresh Analytics'}
                onPress={openAnalyticsDashboard}
                disabled={isLoadingAnalytics}
              />

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.linkText}>← Back to Home</Text>
              </Pressable>
            </ScrollView>
          </View>
        )}

        {screen === 'account' && (
          <View style={styles.pageContainer}>

            <View style={styles.screenHeader}>
              <Text style={styles.screenTitle}>
                My Account
              </Text>

              <Text style={styles.screenSubtitle}>
                Your eKasi Connect profile.
              </Text>
            </View>

            <ScrollView
              contentContainerStyle={styles.accountContent}
            >

              <View style={styles.accountAvatar}>
                {profileImageUrl || auth.currentUser?.photoURL ? (
                  <Image
                    source={{ uri: profileImageUrl || auth.currentUser?.photoURL || '' }}
                    style={styles.accountAvatarImage}
                  />
                ) : (
                  <Text style={styles.accountAvatarText}>
                    {auth.currentUser?.displayName?.charAt(0).toUpperCase() || 'U'}
                  </Text>
                )}
              </View>

              <AppButton
                title={isSubmitting ? 'Uploading picture...' : 'Change Profile Picture'}
                onPress={handleChangeProfilePicture}
                disabled={isSubmitting}
              />

              <Text style={styles.accountName}>
                {auth.currentUser?.displayName || 'User'}
              </Text>

              <Text style={styles.accountRole}>
                {profileRole === 'admin'
                  ? 'ADMINISTRATOR'
                  : profileRole === 'business_owner'
                    ? 'BUSINESS OWNER'
                    : 'COMMUNITY MEMBER'}
              </Text>

              <View style={styles.accountCard}>

                <Text style={styles.accountLabel}>
                  Email Address
                </Text>

                <Text style={styles.accountValue}>
                  {auth.currentUser?.email || ''}
                </Text>

                <View style={styles.separator} />

                <Text style={styles.accountLabel}>
                  Phone Number
                </Text>

                <Text style={styles.accountValue}>
                  {profilePhone || 'Not provided'}
                </Text>

                <View style={styles.separator} />

                <Text style={styles.accountLabel}>
                  Account Type
                </Text>

                <Text style={styles.accountValue}>
                  {profileRole === 'admin'
                    ? 'Administrator'
                    : profileRole === 'business_owner'
                      ? 'Business Owner'
                      : 'Community Member'}
                </Text>

              </View>

              {profileRole === 'admin' && (
                <View style={styles.accountCard}>
                  <Text style={styles.accountLabel}>ADMINISTRATION</Text>
                  <Text style={styles.packageCardTitle}>Platform Analytics</Text>
                  <Text style={styles.packageDescription}>
                    View the current totals across the eKasi Connect platform.
                  </Text>
                  <AppButton
                    title="Open Analytics Dashboard"
                    onPress={openAnalyticsDashboard}
                  />
                </View>
              )}

              {profileRole === 'business_owner' && (
                <View style={styles.accountCard}>
                  <Text style={styles.accountLabel}>ADVERTISING</Text>
                  <Text style={styles.packageCardTitle}>Promote your business or job vacancies</Text>
                  <Text style={styles.packageDescription}>Choose a monthly package starting at R50.</Text>
                  <AppButton title="View Advertising Packages" onPress={openAdvertisingPackages} />
                  <AppButton title="My Subscription" onPress={() => setScreen('mySubscription')} />
                </View>
              )}

              <AppButton
                title="Log Out"
                onPress={handleLogout}
              />

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.linkText}>
                  Back to Home
                </Text>
              </Pressable>

            </ScrollView>

            <View style={styles.bottomNavigation}>

              <Pressable onPress={() => setScreen('home')}>
                <Text style={styles.navText}>⌂{'\n'}Home</Text>
              </Pressable>

              <Pressable onPress={openBusinesses}>
                <Text style={styles.navText}>▣{'\n'}Businesses</Text>
              </Pressable>

              <Pressable onPress={() => setScreen('account')}>
                <Text style={styles.navActive}>●{'\n'}Account</Text>
              </Pressable>

            </View>

          </View>
        )}

            </KeyboardAvoidingView>
    </SafeAreaView>
  </SafeAreaProvider>
  

  );
}

// ========================================
// STYLES
// ========================================

// Shared colours and formatting for the Analytics Dashboard charts.
const analyticsChartConfig = {
  backgroundColor: '#FFFFFF',
  backgroundGradientFrom: '#FFFFFF',
  backgroundGradientTo: '#FFFFFF',
  decimalPlaces: 0,
  color: (opacity = 1) => `rgba(0, 43, 92, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(70, 81, 97, ${opacity})`,
  propsForDots: {
    r: '5',
    strokeWidth: '2',
    stroke: '#FF7900',
  },
  propsForBackgroundLines: {
    stroke: '#E8EDF3',
  },
};

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: NAVY_BLUE,
  },

  keyboardContainer: {
    flex: 1,
  },

  splashContainer: {
    flex: 1,
    backgroundColor: NAVY_BLUE,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
    overflow: 'hidden',
  },

  splashGlowTop: {
    position: 'absolute',
    width: 290,
    height: 290,
    borderRadius: 145,
    backgroundColor: '#0B3D75',
    top: -155,
    right: -125,
  },

  splashGlowBottom: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: '#07366B',
    bottom: -135,
    left: -120,
  },

  splashContent: {
    width: '100%',
    maxWidth: 430,
    alignItems: 'center',
    justifyContent: 'center',
  },

  splashLogoCard: {
    width: '88%',
    height: 145,
    maxWidth: 330,
    backgroundColor: WHITE,
    borderRadius: 24,
    paddingHorizontal: 15,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 9 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 7,
  },

  logo: {
    width: '100%',
    height: '100%',
  },

  splashTownshipScene: {
    width: '100%',
    maxWidth: 360,
    height: 112,
    marginTop: 15,
    marginBottom: 1,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#0B3D75',
  },

  splashSun: {
    position: 'absolute',
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#FFB15C',
    top: 13,
    right: 35,
    opacity: 0.95,
  },

  splashBuilding: {
    position: 'absolute',
    bottom: 13,
    alignItems: 'center',
    justifyContent: 'flex-start',
    borderWidth: 1,
    borderColor: '#D7E3F1',
  },

  splashBuildingOne: {
    left: '9%',
    width: 82,
    height: 49,
    backgroundColor: '#F4A261',
  },

  splashBuildingTwo: {
    left: '38%',
    width: 100,
    height: 68,
    backgroundColor: '#E9EDF2',
  },

  splashBuildingThree: {
    right: '7%',
    width: 78,
    height: 45,
    backgroundColor: '#F4A261',
  },

  splashRoofOne: {
    width: 0,
    height: 0,
    borderLeftWidth: 42,
    borderRightWidth: 42,
    borderBottomWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: ORANGE,
    marginTop: -12,
  },

  splashRoofTwo: {
    width: 0,
    height: 0,
    borderLeftWidth: 51,
    borderRightWidth: 51,
    borderBottomWidth: 14,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FF7900',
    marginTop: -14,
  },

  splashRoofThree: {
    width: 0,
    height: 0,
    borderLeftWidth: 40,
    borderRightWidth: 40,
    borderBottomWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FF7900',
    marginTop: -12,
  },

  splashWindowRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    marginTop: 8,
  },

  splashWindow: {
    width: 11,
    height: 12,
    backgroundColor: NAVY_BLUE,
    borderWidth: 1,
    borderColor: WHITE,
  },

  splashDoor: {
    position: 'absolute',
    width: 13,
    height: 22,
    bottom: 0,
    backgroundColor: NAVY_BLUE,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },

  splashGroundLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    height: 3,
    backgroundColor: '#DCE8F5',
  },

  splashOrangeWave: {
    position: 'absolute',
    width: '120%',
    height: 20,
    bottom: -14,
    left: '-10%',
    backgroundColor: ORANGE,
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
  },

  splashTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#123F70',
    borderRadius: 30,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginTop: 15,
  },

  splashTagDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: ORANGE,
    marginRight: 8,
  },

  splashTagText: {
    color: '#DCE8F5',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },

  splashHeadline: {
    color: WHITE,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 14,
  },

  splashHeadlineAccent: {
    color: ORANGE,
  },

  splashDescription: {
    color: '#DCE7F4',
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 310,
    marginTop: 7,
    marginBottom: 10,
  },

  splashPagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    gap: 7,
  },

  splashDotActive: {
    width: 22,
    height: 7,
    borderRadius: 5,
    backgroundColor: ORANGE,
  },

  splashDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#7892AE',
  },

  splashGetStarted: {
    width: '100%',
    minHeight: 54,
    backgroundColor: ORANGE,
    borderRadius: 16,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 9,
    elevation: 5,
  },

  splashGetStartedText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: '900',
  },

  splashGetStartedArrow: {
    color: WHITE,
    fontSize: 22,
    fontWeight: '700',
    marginLeft: 10,
  },

  splashFooter: {
    color: '#AFC3DA',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.8,
    marginTop: 16,
  },

  button: {
    width: '100%',
    backgroundColor: ORANGE,
    paddingVertical: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 12,
  },

  disabledButton: {
    opacity: 0.6,
  },

  buttonText: {
    color: WHITE,
    fontWeight: 'bold',
    fontSize: 15,
  },

  welcomeScroll: {
    flex: 1,
    backgroundColor: NAVY_BLUE,
  },

  welcomeScrollContent: {
    flexGrow: 1,
    paddingBottom: 28,
    backgroundColor: '#F2F5FA',
  },

  welcomeHero: {
    backgroundColor: NAVY_BLUE,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 30,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },

  welcomeLogo: {
    width: 275,
    height: 150,
    backgroundColor: WHITE,
    borderRadius: 20,
    marginBottom: 18,
  },

  welcomeBrandName: {
    color: WHITE,
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: 0.3,
    marginTop: -2,
  },

  welcomeBrandAccent: {
    color: ORANGE,
  },

  welcomeBrandSlogan: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.6,
    marginTop: 5,
  },

  welcomeOrangeRule: {
    width: 72,
    height: 4,
    borderRadius: 4,
    backgroundColor: ORANGE,
    marginTop: 18,
    marginBottom: 19,
  },

  welcomeTitle: {
    color: WHITE,
    fontSize: 25,
    lineHeight: 31,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 10,
  },

  welcomeSubtitle: {
    color: '#E4ECF6',
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 21,
    maxWidth: 330,
  },

  welcomeFeaturesSection: {
    paddingHorizontal: 18,
    paddingTop: 25,
    paddingBottom: 8,
  },

  welcomeFeaturesHeading: {
    color: NAVY_BLUE,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 15,
  },

  welcomeFeatureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  welcomeFeatureCard: {
    width: '48.2%',
    minHeight: 160,
    backgroundColor: WHITE,
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 15,
    marginBottom: 13,
    borderBottomWidth: 4,
    borderBottomColor: ORANGE,
    shadowColor: '#102A43',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.09,
    shadowRadius: 7,
    elevation: 3,
  },

  welcomeFeatureIcon: {
    fontSize: 30,
    marginBottom: 9,
  },

  welcomeFeatureTitle: {
    color: NAVY_BLUE,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    marginBottom: 7,
  },

  welcomeFeatureDescription: {
    color: '#536273',
    fontSize: 12,
    lineHeight: 17,
  },

  welcomeActions: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },

  welcomeCreateButton: {
    backgroundColor: ORANGE,
    borderRadius: 16,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    shadowColor: '#9A4B08',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 4,
  },

  welcomeCreateButtonText: {
    color: WHITE,
    fontSize: 17,
    fontWeight: '800',
  },

  welcomeLoginButton: {
    alignItems: 'center',
    paddingVertical: 18,
  },

  welcomeLoginText: {
    color: NAVY_BLUE,
    fontSize: 14,
    fontWeight: '600',
  },

  welcomeLoginAccent: {
    color: ORANGE,
    fontWeight: '900',
  },

  formContainer: {
    padding: 22,
    paddingBottom: 45,
    backgroundColor: NAVY_BLUE,
    flexGrow: 1,
  },

  formTitle: {
    color: WHITE,
    fontSize: 25,
    fontWeight: 'bold',
    marginBottom: 7,
    marginTop: 15,
  },

  formSubtitle: {
    color: '#FFD7B5',
    fontSize: 12,
    marginBottom: 25,
  },

  inputGroup: {
    marginBottom: 18,
  },

  inputLabel: {
    color: WHITE,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },

  input: {
    backgroundColor: WHITE,
    height: 52,
    borderRadius: 9,
    paddingHorizontal: 14,
    color: NAVY_BLUE,
    fontSize: 14,
  },

  multilineInput: {
    backgroundColor: WHITE,
    minHeight: 110,
    borderRadius: 9,
    padding: 14,
    color: NAVY_BLUE,
    fontSize: 14,
    textAlignVertical: 'top',
  },

  roleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderRadius: 10,
    padding: 15,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: WHITE,
  },

  roleOptionSelected: {
    borderColor: ORANGE,
    backgroundColor: '#FFF7F0',
  },

  roleTextContainer: {
    flex: 1,
    paddingRight: 10,
  },

  roleTitle: {
    color: NAVY_BLUE,
    fontWeight: 'bold',
    fontSize: 14,
    marginBottom: 5,
  },

  roleDescription: {
    color: '#626B75',
    fontSize: 11,
    lineHeight: 16,
  },

  radio: {
    color: ORANGE,
    fontSize: 23,
  },

  linkText: {
    color: ORANGE,
    textAlign: 'center',
    marginTop: 22,
    fontWeight: 'bold',
    fontSize: 13,
  },

  backLink: {
  color: ORANGE,
  textAlign: 'center',
  marginTop: 20,
  marginBottom: 20,
  fontWeight: 'bold',
  fontSize: 13,
},

  pageContainer: {
    flex: 1,
    backgroundColor: LIGHT_GREY,
  },

  homeHeader: {
    backgroundColor: NAVY_BLUE,
    padding: 23,
    paddingTop: 35,
    paddingBottom: 38,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomLeftRadius: 25,
    borderBottomRightRadius: 25,
  },

  greeting: {
    color: WHITE,
    fontSize: 14,
  },

  brandName: {
    color: WHITE,
    fontSize: 25,
    fontWeight: 'bold',
    marginTop: 4,
  },

  homeSlogan: {
    color: '#FFD7B5',
    fontSize: 11,
    marginTop: 6,
  },

  profileCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: ORANGE,
    justifyContent: 'center',
    alignItems: 'center',
  },

  homeProfileImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },

  profileInitial: {
    color: WHITE,
    fontSize: 20,
    fontWeight: 'bold',
  },

  sectionHeading: {
    paddingHorizontal: 20,
    marginTop: 28,
    marginBottom: 18,
  },

  sectionTitle: {
    color: NAVY_BLUE,
    fontSize: 20,
    fontWeight: 'bold',
  },

  sectionSubtitle: {
    color: '#707070',
    fontSize: 12,
    marginTop: 6,
  },

  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
  },

  categoryCard: {
    width: '48%',
    backgroundColor: WHITE,
    borderRadius: 13,
    padding: 14,
    marginBottom: 13,
    minHeight: 175,
    elevation: 2,
  },

  categoryIcon: {
    fontSize: 25,
    marginBottom: 12,
  },

  categoryTitle: {
    color: NAVY_BLUE,
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 7,
  },

  categoryDescription: {
    color: '#777777',
    fontSize: 11,
    lineHeight: 17,
  },

  exploreText: {
    color: ORANGE,
    fontWeight: 'bold',
    fontSize: 11,
    marginTop: 12,
  },

  featuredCard: {
    backgroundColor: NAVY_BLUE,
    margin: 17,
    padding: 22,
    borderRadius: 16,
  },

  featuredLabel: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 2,
  },

  featuredTitle: {
    color: WHITE,
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 10,
  },

  featuredDescription: {
    color: WHITE,
    fontSize: 12,
    lineHeight: 20,
    marginTop: 9,
  },

  featuredButton: {
    backgroundColor: ORANGE,
    alignSelf: 'flex-start',
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 17,
  },

  featuredButtonText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: 'bold',
  },

  bottomNavigation: {
    flexDirection: 'row',
    backgroundColor: WHITE,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#EEEEEE',
  },

  navText: {
    color: '#666666',
    textAlign: 'center',
    fontSize: 10,
  },

  navActive: {
    color: ORANGE,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: 'bold',
  },

  screenHeader: {
    backgroundColor: NAVY_BLUE,
    paddingHorizontal: 22,
    paddingTop: 30,
    paddingBottom: 28,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },

  screenTitle: {
    color: WHITE,
    fontSize: 24,
    fontWeight: 'bold',
  },

  screenSubtitle: {
    color: '#FFD7B5',
    fontSize: 12,
    marginTop: 7,
  },

  businessList: {
    padding: 18,
    paddingBottom: 35,
  },

  refreshButton: {
    alignSelf: 'flex-end',
    padding: 10,
    marginBottom: 8,
  },

  refreshButtonText: {
    color: NAVY_BLUE,
    fontWeight: 'bold',
    fontSize: 12,
  },

  loadingIndicator: {
    marginTop: 30,
  },

  emptyCard: {
    backgroundColor: WHITE,
    borderRadius: 13,
    padding: 22,
    alignItems: 'center',
    marginTop: 15,
  },

  emptyTitle: {
    color: NAVY_BLUE,
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },

  emptyText: {
    color: '#666666',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 18,
  },

  businessCard: {
    backgroundColor: WHITE,
    borderRadius: 13,
    padding: 17,
    marginBottom: 13,
    elevation: 2,
  },

  businessCardImage: {
    width: '100%',
    height: 180,
    borderRadius: 10,
    marginBottom: 12,
    backgroundColor: LIGHT_GREY,
  },

  selectedBusinessImage: {
    width: '100%',
    height: 190,
    borderRadius: 10,
    marginTop: 12,
    backgroundColor: LIGHT_GREY,
  },

  choosePhotoButton: {
    backgroundColor: NAVY_BLUE,
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 15,
    alignItems: 'center',
  },

  choosePhotoButtonText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: 'bold',
  },

  photoHint: {
    color: '#626B75',
    fontSize: 12,
    marginTop: 8,
  },

  businessCardCategory: {
    color: ORANGE,
    fontSize: 10,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: 6,
  },

  businessCardName: {
    color: NAVY_BLUE,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
  },

  businessCardDescription: {
    color: '#555555',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },

  businessCardDetail: {
    color: '#4F5965',
    fontSize: 12,
    marginTop: 5,
  },

  jobSearchInput: {
    backgroundColor: WHITE,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: NAVY_BLUE,
    fontSize: 13,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E6EC',
  },
  jobCard: {
    backgroundColor: WHITE,
    borderRadius: 13,
    padding: 17,
    marginBottom: 14,
    elevation: 2,
  },
  jobEmploymentType: {
    color: ORANGE,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 7,
  },
  jobCardTitle: {
    color: NAVY_BLUE,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  jobCompany: {
    color: '#626B75',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  jobCardDetail: {
    color: '#4F5965',
    fontSize: 12,
    marginTop: 5,
  },
  jobActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  jobEditButton: {
    flex: 1,
    backgroundColor: NAVY_BLUE,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginRight: 6,
  },
  jobDeleteButton: {
    flex: 1,
    backgroundColor: '#FCE8E8',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginLeft: 6,
  },
  jobEditText: { color: WHITE, fontWeight: 'bold', fontSize: 12 },
  jobDeleteText: { color: '#B42318', fontWeight: 'bold', fontSize: 12 },
  jobDetailsCard: {
    width: '100%',
    backgroundColor: WHITE,
    borderRadius: 14,
    padding: 18,
    elevation: 2,
  },
  jobDetailsTitle: {
    color: NAVY_BLUE,
    fontSize: 23,
    fontWeight: 'bold',
    marginBottom: 6,
  },
  jobDetailsLabel: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: 'bold',
    marginTop: 18,
    marginBottom: 5,
  },
  jobDetailsValue: {
    color: '#424B55',
    fontSize: 13,
    lineHeight: 20,
  },

  packageScreenContent: {
    padding: 18,
    paddingBottom: 40,
  },
  packageCard: {
    backgroundColor: WHITE,
    borderRadius: 15,
    padding: 19,
    marginBottom: 16,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#E6EAF0',
  },
  packageRecommended: {
    borderColor: ORANGE,
    borderWidth: 2,
  },
  packageRecommendedLabel: {
    color: ORANGE,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 9,
  },
  packageName: {
    color: NAVY_BLUE,
    fontSize: 21,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  packagePriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  packagePrice: {
    color: ORANGE,
    fontSize: 29,
    fontWeight: 'bold',
  },
  packagePerMonth: {
    color: '#687381',
    fontSize: 13,
  },
  packageDescription: {
    color: '#59636F',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  packageFeature: {
    color: '#344054',
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 5,
  },
  packageDetailsCard: {
    backgroundColor: WHITE,
    borderRadius: 15,
    padding: 21,
    elevation: 2,
  },
  packageSectionTitle: {
    color: NAVY_BLUE,
    fontSize: 15,
    fontWeight: 'bold',
    marginTop: 12,
    marginBottom: 12,
  },
  packageNotice: {
    backgroundColor: '#FFF4E8',
    borderRadius: 10,
    padding: 13,
    marginTop: 17,
    marginBottom: 5,
  },
  packageNoticeTitle: {
    color: NAVY_BLUE,
    fontWeight: 'bold',
    fontSize: 13,
    marginBottom: 5,
  },
  packageNoticeText: {
    color: '#59636F',
    fontSize: 12,
    lineHeight: 18,
  },
  packageFinePrint: {
    color: '#687381',
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    marginHorizontal: 8,
    marginTop: 4,
  },
  pendingStatus: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF0D9',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginVertical: 12,
  },
  pendingStatusText: {
    color: '#8A4B08',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.6,
  },
  packageCardTitle: {
    color: NAVY_BLUE,
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 7,
  },

  adminHomeShortcut: {
    backgroundColor: WHITE,
    marginHorizontal: 17,
    marginTop: 18,
    padding: 17,
    borderRadius: 14,
    borderLeftWidth: 4,
    borderLeftColor: ORANGE,
  },
  adminShortcutTitle: {
    color: ORANGE,
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  adminShortcutDescription: {
    color: '#59636F',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 7,
  },
  analyticsContent: {
    padding: 18,
    paddingBottom: 40,
  },
  analyticsIntroCard: {
    backgroundColor: WHITE,
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
  },
  analyticsIntroTitle: {
    color: NAVY_BLUE,
    fontSize: 17,
    fontWeight: 'bold',
  },
  analyticsIntroText: {
    color: '#59636F',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 7,
  },
  analyticsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  analyticsCard: {
    width: '48%',
    minHeight: 135,
    backgroundColor: WHITE,
    borderRadius: 14,
    padding: 16,
    marginBottom: 13,
    elevation: 2,
  },
  analyticsIcon: {
    fontSize: 23,
    marginBottom: 8,
  },
  analyticsNumber: {
    color: NAVY_BLUE,
    fontSize: 27,
    fontWeight: 'bold',
  },
  analyticsLabel: {
    color: '#59636F',
    fontSize: 11,
    marginTop: 5,
  },

  analyticsChartCard: {
    backgroundColor: WHITE,
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
    marginBottom: 4,
    elevation: 2,
    overflow: 'hidden',
  },
  analyticsChartTitle: {
    color: NAVY_BLUE,
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 4,
    marginTop: 4,
  },
  analyticsChartSubtitle: {
    color: '#657184',
    fontSize: 11,
    lineHeight: 16,
    marginLeft: 4,
    marginTop: 6,
    marginBottom: 10,
  },
  analyticsChart: {
    borderRadius: 10,
    marginLeft: -6,
  },

  accountContent: {
    padding: 22,
    alignItems: 'center',
  },

  accountAvatar: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: ORANGE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  accountAvatarText: {
    color: WHITE,
    fontSize: 34,
    fontWeight: 'bold',
  },

  accountAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
  },

  passwordHint: {
    color: '#687386',
    fontSize: 12,
    lineHeight: 18,
    marginTop: -10,
    marginBottom: 14,
  },

  accountName: {
    color: NAVY_BLUE,
    fontSize: 20,
    fontWeight: 'bold',
  },

  accountRole: {
    color: ORANGE,
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 1.5,
    marginTop: 6,
    marginBottom: 22,
  },

  accountCard: {
    width: '100%',
    backgroundColor: WHITE,
    borderRadius: 14,
    padding: 18,
    elevation: 2,
    marginBottom: 20,
  },

  accountLabel: {
    color: '#777777',
    fontSize: 11,
    marginBottom: 5,
  },

  accountValue: {
    color: NAVY_BLUE,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },

  separator: {
    height: 1,
    backgroundColor: '#EEEEEE',
    marginVertical: 10,
  },

});
