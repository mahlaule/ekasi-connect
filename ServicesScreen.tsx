import React, { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { auth, db } from './firebaseConfig';
import {
  CLOUDINARY_API_KEY,
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_UPLOAD_PRESET,
} from './cloudinaryConfig';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';

type ServiceRole = 'community_member' | 'business_owner'| 'admin';

type ServiceListing = {
  id: string;
  ownerUid: string;
  providerName: string;
  serviceName: string;
  category: string;
  description: string;
  location: string;
  contactPhone: string;
  imageUrl: string;
};

type Props = {
  profileRole: ServiceRole;
  profilePhone: string;
  onBack: () => void;
};

const NAVY_BLUE = '#002B5C';
const ORANGE = '#FF7900';

// Categories help residents find the type of service they need.
const CATEGORIES = [
  'Plumbing',
  'Electrical',
  'Carpentry',
  'Motor Mechanics',
  'Cleaning',
  'Gardening',
  'Painting',
  'Hairdressing & Beauty',
  'Tiling',
  'Building',
  'Other',
];

export default function ServicesScreen({ profileRole, profilePhone, onBack }: Props) {
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [myServicesOnly, setMyServicesOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [selectedService, setSelectedService] = useState<ServiceListing | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form values are kept in state so users can create and edit their listings.
  const [serviceName, setServiceName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contactPhone, setContactPhone] = useState(profilePhone);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');

  useEffect(() => {
    void loadServices();
  }, []);

  const loadServices = async () => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'services'));
      const rows: ServiceListing[] = snapshot.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          ownerUid: data.ownerUid || '',
          providerName: data.providerName || 'Community service provider',
          serviceName: data.serviceName || '',
          category: data.category || 'Other',
          description: data.description || '',
          location: data.location || '',
          contactPhone: data.contactPhone || '',
          imageUrl: data.imageUrl || '',
        };
      });
      rows.sort((a, b) => a.serviceName.localeCompare(b.serviceName));
      setServices(rows);
    } catch (error: any) {
      console.log('LOAD SERVICES ERROR:', error);
      Alert.alert(
        'Unable to load services',
        error?.message || 'Please check your Firestore services collection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const chooseImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Photo permission required', 'Please allow eKasi Connect to access your photos.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setImageUri(result.assets[0].uri);
      }
    } catch (error: any) {
      Alert.alert('Photo selection failed', error?.message || 'Please try again.');
    }
  };

  // Upload service photos using the same Cloudinary configuration as Projects.
  const uploadServiceImage = async (uri: string): Promise<string> => {
    const imageFile = new File(uri);
    if (!imageFile.exists) {
      throw new Error('The selected service photo could not be found.');
    }

    const formData = new FormData();
    formData.append('file', imageFile);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('api_key', CLOUDINARY_API_KEY);

    const uploadUrl =
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

    const response = await expoFetch(uploadUrl, {
      method: 'POST',
      body: formData,
    });
    const result = await response.json();

    if (!response.ok || !result.secure_url) {
      throw new Error(result?.error?.message || 'Cloudinary could not upload the service photo.');
    }

    return result.secure_url as string;
  };

  const resetForm = () => {
    setEditingId(null);
    setServiceName('');
    setCategory(CATEGORIES[0]);
    setDescription('');
    setLocation('');
    setContactPhone(profilePhone);
    setImageUri(null);
    setExistingImageUrl('');
  };

  const startNewService = () => {
    if (!auth.currentUser) {
      Alert.alert('Login required', 'Please log in before advertising a service.');
      return;
    }
    resetForm();
    setShowForm(true);
    setSelectedService(null);
  };

  const startEdit = (service: ServiceListing) => {
    setEditingId(service.id);
    setServiceName(service.serviceName);
    setCategory(CATEGORIES.includes(service.category) ? service.category : 'Other');
    setDescription(service.description);
    setLocation(service.location);
    setContactPhone(service.contactPhone);
    setImageUri(null);
    setExistingImageUrl(service.imageUrl);
    setSelectedService(null);
    setShowForm(true);
  };

  const saveService = async () => {
    if (saving) return;

    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Login required', 'Please log in before saving a service listing.');
      return;
    }

    if (!serviceName.trim() || !description.trim() || !location.trim() || !contactPhone.trim()) {
      Alert.alert(
        'Missing information',
        'Please complete the service name, description, location and contact number.'
      );
      return;
    }

    setSaving(true);
    try {
      // Keep the old photo if the owner edits a listing without choosing a new one.
      const imageUrl = imageUri ? await uploadServiceImage(imageUri) : existingImageUrl;

      const serviceData = {
        serviceName: serviceName.trim(),
        category,
        description: description.trim(),
        location: location.trim(),
        contactPhone: contactPhone.trim(),
        imageUrl,
        updatedAt: serverTimestamp(),
      };

      if (editingId) {
        // Only the owner should be allowed to update this document (enforced by Firestore rules).
        await updateDoc(doc(db, 'services', editingId), serviceData);
        Alert.alert('Service updated', 'Your service listing has been updated.');
      } else {
        await addDoc(collection(db, 'services'), {
          ...serviceData,
          ownerUid: user.uid,
          providerName: user.displayName || 'Community service provider',
          createdAt: serverTimestamp(),
        });
        Alert.alert('Service published', 'Your service is now listed in the community directory.');
      }

      resetForm();
      setShowForm(false);
      setMyServicesOnly(false);
      setCategoryFilter('All');
      await loadServices();
    } catch (error: any) {
      console.log('SAVE SERVICE ERROR:', error);
      Alert.alert(
        'Could not save service',
        error?.message || 'Please check your Firestore services permissions and try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const removeService = (service: ServiceListing) => {
    Alert.alert('Delete service', `Are you sure you want to delete "${service.serviceName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'services', service.id));
            setServices((current) => current.filter((item) => item.id !== service.id));
            setSelectedService(null);
          } catch (error: any) {
            console.log('DELETE SERVICE ERROR:', error);
            Alert.alert('Delete failed', error?.message || 'We could not delete this service.');
          }
        },
      },
    ]);
  };

  const contactProvider = async (number: string) => {
    const phoneUrl = `tel:${number.replace(/[^\d+]/g, '')}`;
    try {
      await Linking.openURL(phoneUrl);
    } catch {
      Alert.alert('Unable to open phone', `Please call ${number} directly.`);
    }
  };

  const visibleServices = services.filter((service) => {
    const matchesMine = !myServicesOnly || service.ownerUid === auth.currentUser?.uid;
    const matchesCategory = categoryFilter === 'All' || service.category === categoryFilter;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      [service.serviceName, service.category, service.description, service.location, service.providerName]
        .some((value) => value.toLowerCase().includes(term));
    return matchesMine && matchesCategory && matchesSearch;
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
    <View style={styles.page}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          hitSlop={10}
          onPress={
            showForm
              ? () => { setShowForm(false); resetForm(); }
              : selectedService
                ? () => setSelectedService(null)
                : onBack
          }
        >
          <Text style={styles.backArrow}>‹</Text>
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <Text style={styles.heading}>
          {showForm ? (editingId ? 'Edit Service' : 'Advertise a Service') :
            selectedService ? 'Service Details' : 'Community Services'}
        </Text>
        <Text style={styles.subheading}>
          {showForm
            ? 'Tell the community what service you provide.'
            : selectedService
              ? 'Contact a local service provider.'
              : 'Find trusted skills and services in your community.'}
        </Text>
      </View>

      {showForm ? (
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Service name *</Text>
          <TextInput
            style={styles.input}
            value={serviceName}
            onChangeText={setServiceName}
            placeholder="e.g. Plumbing and leak repairs"
          />

          <Text style={styles.label}>Service category *</Text>
          <View style={styles.chips}>
            {CATEGORIES.map((item) => (
              <Pressable
                key={item}
                style={[styles.chip, category === item && styles.chipSelected]}
                onPress={() => setCategory(item)}
              >
                <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>Description *</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the work you do, your experience and the areas you serve."
            multiline
          />

          <Text style={styles.label}>Service location / area *</Text>
          <TextInput
            style={styles.input}
            value={location}
            onChangeText={setLocation}
            placeholder="e.g. Tembisa, Gauteng"
          />

          <Text style={styles.label}>Contact number *</Text>
          <TextInput
            style={styles.input}
            value={contactPhone}
            onChangeText={setContactPhone}
            placeholder="Enter your contact number"
            keyboardType="phone-pad"
          />

          <Text style={styles.label}>Service photo (optional)</Text>
          <Pressable style={styles.imageButton} onPress={chooseImage}>
            <Text style={styles.imageButtonText}>
              {imageUri || existingImageUrl ? 'Change Service Photo' : '＋ Add Service Photo'}
            </Text>
          </Pressable>
          {(imageUri || existingImageUrl) ? (
            <Image source={{ uri: imageUri || existingImageUrl }} style={styles.preview} />
          ) : (
            <Text style={styles.hint}>You can publish your listing without a photo.</Text>
          )}

          <Pressable
            style={[styles.primaryButton, saving && styles.disabled]}
            onPress={saveService}
            disabled={saving}
          >
            {saving
              ? <ActivityIndicator color="#FFFFFF" />
              : <Text style={styles.primaryText}>{editingId ? 'Save Changes' : 'Publish Service'}</Text>}
          </Pressable>
          <Text style={styles.note}>
            Basic service listings are free. You can edit or delete only services posted from your account.
          </Text>
        </ScrollView>
      ) : selectedService ? (
        <ScrollView contentContainerStyle={styles.list}>
          {selectedService.imageUrl ? (
            <Image source={{ uri: selectedService.imageUrl }} style={styles.detailImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.placeholderIcon}>🛠️</Text>
              <Text style={styles.placeholderText}>LOCAL SERVICE</Text>
            </View>
          )}
          <View style={styles.detailCard}>
            <Text style={styles.categoryLabel}>{selectedService.category}</Text>
            <Text style={styles.detailTitle}>{selectedService.serviceName}</Text>
            <Text style={styles.detailMeta}>Provider: {selectedService.providerName}</Text>
            <Text style={styles.detailHeading}>Description</Text>
            <Text style={styles.detailText}>{selectedService.description}</Text>
            <Text style={styles.detailHeading}>Service Area</Text>
            <Text style={styles.detailText}>📍 {selectedService.location}</Text>
            <Text style={styles.detailHeading}>Contact</Text>
            <Text style={styles.detailText}>☎ {selectedService.contactPhone}</Text>
            <Pressable
              style={styles.primaryButton}
              onPress={() => contactProvider(selectedService.contactPhone)}
            >
              <Text style={styles.primaryText}>Call Service Provider</Text>
            </Pressable>
            {selectedService.ownerUid === auth.currentUser?.uid ? (
              <View style={styles.ownerActions}>
                <Pressable style={styles.editButton} onPress={() => startEdit(selectedService)}>
                  <Text style={styles.editText}>Edit Listing</Text>
                </Pressable>
                <Pressable style={styles.deleteButton} onPress={() => removeService(selectedService)}>
                  <Text style={styles.deleteText}>Delete Listing</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      ) : (
        <>
          <View style={styles.actions}>
            <TextInput
              style={styles.search}
              value={search}
              onChangeText={setSearch}
              placeholder="Search services, skills or areas"
              placeholderTextColor="#7A8492"
            />
            <Pressable style={styles.primaryButtonSmall} onPress={startNewService}>
              <Text style={styles.primaryText}>＋ Advertise Your Service</Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryFilters}>
            {['All', ...CATEGORIES].map((item) => (
              <Pressable
                key={item}
                style={[styles.filterChip, categoryFilter === item && styles.filterChipActive]}
                onPress={() => setCategoryFilter(item)}
              >
                <Text style={[styles.filterChipText, categoryFilter === item && styles.filterChipTextActive]}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.filterRow}>
            <Pressable
              style={[styles.filter, !myServicesOnly && styles.filterActive]}
              onPress={() => setMyServicesOnly(false)}
            >
              <Text style={[styles.filterText, !myServicesOnly && styles.filterTextActive]}>All Services</Text>
            </Pressable>
            <Pressable
              style={[styles.filter, myServicesOnly && styles.filterActive]}
              onPress={() => setMyServicesOnly(true)}
            >
              <Text style={[styles.filterText, myServicesOnly && styles.filterTextActive]}>My Services</Text>
            </Pressable>
            <Pressable onPress={loadServices}>
              <Text style={styles.refresh}>↻ Refresh</Text>
            </Pressable>
          </View>

          {loading ? (
            <ActivityIndicator style={{ marginTop: 30 }} size="large" color={ORANGE} />
          ) : (
            <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
              {visibleServices.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyIcon}>🛠️</Text>
                  <Text style={styles.emptyTitle}>No services found</Text>
                  <Text style={styles.emptyText}>
                    Try another search or be the first to advertise a local service.
                  </Text>
                  <Pressable style={styles.primaryButton} onPress={startNewService}>
                    <Text style={styles.primaryText}>Advertise the First Service</Text>
                  </Pressable>
                </View>
              ) : visibleServices.map((service) => (
                <Pressable
                  key={service.id}
                  style={styles.card}
                  onPress={() => setSelectedService(service)}
                >
                  {service.imageUrl ? (
                    <Image source={{ uri: service.imageUrl }} style={styles.serviceImage} />
                  ) : (
                    <View style={styles.cardPlaceholder}>
                      <Text style={styles.placeholderIcon}>🛠️</Text>
                      <Text style={styles.placeholderText}>LOCAL SERVICE</Text>
                    </View>
                  )}
                  <View style={styles.cardBody}>
                    <Text style={styles.categoryLabel}>{service.category}</Text>
                    <Text style={styles.serviceTitle}>{service.serviceName}</Text>
                    <Text style={styles.meta}>📍 {service.location}</Text>
                    <Text style={styles.description} numberOfLines={3}>{service.description}</Text>
                    <Text style={styles.provider}>Provided by {service.providerName}</Text>
                    <Text style={styles.viewDetails}>View Service Details →</Text>
                    {service.ownerUid === auth.currentUser?.uid ? (
                      <View style={styles.ownerActions}>
                        <Pressable
                          style={styles.editButton}
                          onPress={(event) => {
                            event.stopPropagation();
                            startEdit(service);
                          }}
                        >
                          <Text style={styles.editText}>Edit</Text>
                        </Pressable>
                        <Pressable
                          style={styles.deleteButton}
                          onPress={(event) => {
                            event.stopPropagation();
                            removeService(service);
                          }}
                        >
                          <Text style={styles.deleteText}>Delete</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </>
      )}
    </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: NAVY_BLUE },
  page: { flex: 1, backgroundColor: '#F5F7FA' },
  header: {
    backgroundColor: NAVY_BLUE,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginBottom: 16,
    paddingVertical: 5,
    paddingRight: 14,
  },
  backArrow: { color: '#FFFFFF', fontSize: 28, lineHeight: 30, marginRight: 5 },
  back: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  heading: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', letterSpacing: 0.1 },
  subheading: { color: '#DCE8F6', fontSize: 13, marginTop: 7, lineHeight: 19 },
  actions: { paddingHorizontal: 18, paddingTop: 18, gap: 12 },
  search: {
    backgroundColor: '#FFFFFF', borderRadius: 14, paddingHorizontal: 16,
    paddingVertical: 14, fontSize: 14, borderWidth: 1, borderColor: '#E1E7EF', color: NAVY_BLUE,
  },
  primaryButtonSmall: {
    backgroundColor: ORANGE, borderRadius: 14, paddingVertical: 15,
    alignItems: 'center', elevation: 2,
  },
  primaryButton: {
    backgroundColor: ORANGE, borderRadius: 14, paddingVertical: 15,
    paddingHorizontal: 18, alignItems: 'center', marginTop: 14,
  },
  primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  disabled: { opacity: 0.6 },
  categoryFilters: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 8, gap: 9, alignItems: 'center' },
  filterChip: {
    borderRadius: 22, paddingHorizontal: 15, paddingVertical: 10,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E6EE',
  },
  filterChipActive: { backgroundColor: NAVY_BLUE, borderColor: NAVY_BLUE },
  filterChipText: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700' },
  filterChipTextActive: { color: '#FFFFFF' },
  filterRow: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingHorizontal: 18, paddingVertical: 12,
  },
  filter: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#E9EEF5' },
  filterActive: { backgroundColor: NAVY_BLUE },
  filterText: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  refresh: { color: NAVY_BLUE, fontWeight: '700', fontSize: 12, paddingHorizontal: 5 },
  list: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 40 },
  empty: {
    backgroundColor: '#FFFFFF', borderRadius: 22, padding: 26,
    alignItems: 'center', marginTop: 22, borderWidth: 1, borderColor: '#E9EDF3',
  },
  emptyIcon: { fontSize: 42, marginBottom: 12 },
  emptyTitle: { color: NAVY_BLUE, fontSize: 19, fontWeight: '800' },
  emptyText: { color: '#697586', textAlign: 'center', marginTop: 9, lineHeight: 20, fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden', marginBottom: 16,
    borderWidth: 1, borderColor: '#E9EDF3', elevation: 2,
  },
  serviceImage: { width: '100%', height: 180, backgroundColor: '#E8EDF3' },
  cardPlaceholder: { height: 145, backgroundColor: '#EAF0F7', alignItems: 'center', justifyContent: 'center' },
  imagePlaceholder: { height: 210, backgroundColor: NAVY_BLUE, alignItems: 'center', justifyContent: 'center', borderRadius: 18, marginBottom: 14 },
  placeholderIcon: { fontSize: 40, marginBottom: 8 },
  placeholderText: { color: NAVY_BLUE, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  cardBody: { padding: 17 },
  categoryLabel: { color: ORANGE, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7 },
  serviceTitle: { color: NAVY_BLUE, fontSize: 19, fontWeight: '800', marginTop: 6 },
  meta: { color: '#657184', fontSize: 13, marginTop: 9 },
  description: { color: '#465161', fontSize: 13, lineHeight: 20, marginTop: 10 },
  provider: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700', marginTop: 12 },
  viewDetails: { color: ORANGE, fontSize: 13, fontWeight: '800', marginTop: 14 },
  detailImage: { width: '100%', height: 220, borderRadius: 18, margin: 18, marginBottom: 4, backgroundColor: '#E8EDF3' },
  detailCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, margin: 18, marginTop: 12, borderWidth: 1, borderColor: '#E9EDF3', elevation: 2 },
  detailTitle: { color: NAVY_BLUE, fontSize: 24, fontWeight: '800', marginTop: 8 },
  detailMeta: { color: '#657184', fontSize: 13, marginTop: 9 },
  detailHeading: { color: ORANGE, fontSize: 12, fontWeight: '800', marginTop: 20, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  detailText: { color: '#465161', fontSize: 14, lineHeight: 21 },
  ownerActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  editButton: { backgroundColor: '#EAF0F7', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 18 },
  editText: { color: NAVY_BLUE, fontWeight: '800' },
  deleteButton: { backgroundColor: '#FFF0ED', borderRadius: 11, paddingVertical: 11, paddingHorizontal: 18 },
  deleteText: { color: '#B42318', fontWeight: '800' },
  form: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 42 },
  label: { color: NAVY_BLUE, fontSize: 13, fontWeight: '800', marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE3EC', borderRadius: 13, paddingHorizontal: 15, paddingVertical: 14, color: '#1F2937', fontSize: 14 },
  multiline: { minHeight: 115, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  chip: { borderWidth: 1, borderColor: '#D7DEE8', borderRadius: 20, paddingHorizontal: 13, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  chipSelected: { backgroundColor: NAVY_BLUE, borderColor: NAVY_BLUE },
  chipText: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700' },
  chipTextSelected: { color: '#FFFFFF' },
  imageButton: { borderWidth: 1.5, borderColor: ORANGE, borderStyle: 'dashed', borderRadius: 14, padding: 17, alignItems: 'center', marginTop: 8, backgroundColor: '#FFF9F3' },
  imageButtonText: { color: NAVY_BLUE, fontWeight: '800', fontSize: 13 },
  preview: { width: '100%', height: 190, borderRadius: 14, marginTop: 13 },
  hint: { color: '#687386', fontSize: 12, marginTop: 9 },
  note: { color: '#687386', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 14 },
});
