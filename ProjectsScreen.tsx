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
  Platform,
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

type ProjectStatus = 'Open' | 'In Progress' | 'Completed';
type ProjectRole = 'community_member' | 'business_owner' | 'admin';

type ProjectListing = {
  id: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  category: string;
  description: string;
  location: string;
  contactPhone: string;
  imageUrl: string;
  status: ProjectStatus;
};

type Props = {
  profileRole: ProjectRole;
  profilePhone: string;
  onBack: () => void;
};

const NAVY_BLUE = '#002B5C';
const ORANGE = '#FF7900';
const CATEGORIES = [
  'Community Clean-up',
  'Community Garden',
  'Youth Development',
  'Education',
  'Sports & Recreation',
  'Community Safety',
  'Fundraising',
  'Other',
];
const STATUSES: ProjectStatus[] = ['Open', 'In Progress', 'Completed'];

export default function ProjectsScreen({ profileRole, profilePhone, onBack }: Props) {
  const [projects, setProjects] = useState<ProjectListing[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [myProjectsOnly, setMyProjectsOnly] = useState(false);
  // These two states control the category and status filters on the project list.
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  const [showForm, setShowForm] = useState(false);
  // Stores the project currently being viewed on the full details screen.
  const [selectedProject, setSelectedProject] = useState<ProjectListing | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contactPhone, setContactPhone] = useState(profilePhone);
  const [status, setStatus] = useState<ProjectStatus>('Open');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState('');

  useEffect(() => {
    void loadProjects();
  }, []);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'projects'));
      const rows: ProjectListing[] = snapshot.docs.map((item) => {
        const data = item.data();
        return {
          id: item.id,
          ownerUid: data.ownerUid || '',
          ownerName: data.ownerName || 'Community member',
          title: data.title || '',
          category: data.category || 'Other',
          description: data.description || '',
          location: data.location || '',
          contactPhone: data.contactPhone || '',
          imageUrl: data.imageUrl || '',
          status: STATUSES.includes(data.status) ? data.status : 'Open',
        };
      });
      rows.sort((a, b) => a.title.localeCompare(b.title));
      setProjects(rows);
    } catch (error: any) {
      console.log('LOAD PROJECTS ERROR:', error);
      Alert.alert('Unable to load projects', error?.message || 'Please try again.');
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

  
// Upload the selected project photo to Cloudinary.
// This version supports both web browsers and Android.
const uploadProjectImage = async (uri: string): Promise<string> => {
  const formData = new FormData();

  if (Platform.OS === 'web') {
    // On web, convert the selected image URI into a Blob.
    const imageResponse = await fetch(uri);

    if (!imageResponse.ok) {
      throw new Error('Could not read the selected project photo.');
    }

    const imageBlob = await imageResponse.blob();

    formData.append('file', imageBlob, 'project-photo.jpg');
  } else {
    // On Android, use the local image URI directly.
    formData.append(
      'file',
      {
        uri,
        name: 'project-photo.jpg',
        type: 'image/jpeg',
      } as any
    );
  }

  // Add Cloudinary upload credentials.
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('api_key', CLOUDINARY_API_KEY);

  const url = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`;

  // Upload the image.
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
  });

  const result = await response.json();

  if (!response.ok || !result.secure_url) {
    throw new Error(
      result.error?.message || 'Cloudinary could not upload the project photo.'
    );
  }

  return result.secure_url as string;
};


  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory(CATEGORIES[0]);
    setDescription('');
    setLocation('');
    setContactPhone(profilePhone);
    setStatus('Open');
    setImageUri(null);
    setExistingImageUrl('');
  };

  const startNewProject = () => {
    if (!auth.currentUser) {
      Alert.alert('Login required', 'Please log in before posting a community project.');
      return;
    }
    if (profileRole !== 'community_member' && profileRole !== 'business_owner') {
      Alert.alert('Account required', 'Please sign in to post a project.');
      return;
    }
    resetForm();
    setShowForm(true);
  };

  const startEdit = (project: ProjectListing) => {
    setEditingId(project.id);
    setTitle(project.title);
    setCategory(project.category);
    setDescription(project.description);
    setLocation(project.location);
    setContactPhone(project.contactPhone);
    setStatus(project.status);
    setImageUri(null);
    setExistingImageUrl(project.imageUrl);
    setShowForm(true);
  };

const saveProject = async () => {
  if (saving) return;

  // Display messages on both web and Android.
  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const user = auth.currentUser;

  // 1. Check whether the user is logged in.
  if (!user) {
    showMessage(
      'Login required',
      'Please log in before publishing a project.'
    );
    return;
  }

  // 2. Validate required fields.
  if (
    !title.trim() ||
    !description.trim() ||
    !location.trim() ||
    !contactPhone.trim()
  ) {
    showMessage(
      'Missing information',
      'Please enter the project title, description, location and contact number.'
    );
    return;
  }

  // 3. Validate contact number.
  const phonePattern = /^[+]?[\d\s()-]{9,20}$/;

  if (!phonePattern.test(contactPhone.trim())) {
    showMessage(
      'Invalid contact number',
      'Please enter a valid contact number.'
    );
    return;
  }

  // 4. Require a photo when creating a new project.
  if (!editingId && !imageUri) {
    showMessage(
      'Project photo required',
      'Please select a photo for your project.'
    );
    return;
  }

  setSaving(true);

  try {
    // Upload the selected photo or retain the existing image when editing.
    const imageUrl = imageUri
      ? await uploadProjectImage(imageUri)
      : existingImageUrl;

    const projectData = {
      title: title.trim(),
      category,
      description: description.trim(),
      location: location.trim(),
      contactPhone: contactPhone.trim(),
      imageUrl,
      status,
      updatedAt: serverTimestamp(),
    };

    if (editingId) {
      // Update an existing project.
      await updateDoc(
        doc(db, 'projects', editingId),
        projectData
      );

      showMessage(
        'Project updated successfully!',
        'Your community project has been updated.'
      );
    } else {
      // Publish a new project.
      await addDoc(
        collection(db, 'projects'),
        {
          ...projectData,
          ownerUid: user.uid,
          ownerName: user.displayName || 'Community member',
          createdAt: serverTimestamp(),
        }
      );

      showMessage(
        'Project published successfully!',
        'Your project is now available to the community.'
      );
    }

    // Clear the form and refresh the project list.
    resetForm();
    setShowForm(false);
    setMyProjectsOnly(false);

    await loadProjects();

  } catch (error: any) {
    console.log('SAVE PROJECT ERROR:', error);

    showMessage(
      'Could not save project',
      error?.message || 'Please check your connection and try again.'
    );

  } finally {
    setSaving(false);
  }
};


  const removeProject = (project: ProjectListing) => {
    Alert.alert('Delete project', `Are you sure you want to delete "${project.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDoc(doc(db, 'projects', project.id));
            setProjects((current) => current.filter((item) => item.id !== project.id));
          } catch (error: any) {
            Alert.alert('Delete failed', error?.message || 'We could not delete this project.');
          }
        },
      },
    ]);
  };

  const visibleProjects = projects.filter((project) => {
    const matchesMine = !myProjectsOnly || project.ownerUid === auth.currentUser?.uid;
    const term = search.trim().toLowerCase();
    const matchesSearch = !term || [project.title, project.category, project.description, project.location]
      .some((value) => value.toLowerCase().includes(term));
    const matchesCategory = categoryFilter === 'All Categories' || project.category === categoryFilter;
    const matchesStatus = statusFilter === 'All Statuses' || project.status === statusFilter;
    return matchesMine && matchesSearch && matchesCategory && matchesStatus;
  });

  // Keep status text and its soft background visually consistent across cards and details.
  const statusColor = (value: ProjectStatus) => value === 'Completed' ? '#25834A' : value === 'In Progress' ? ORANGE : NAVY_BLUE;
  const statusBackground = (value: ProjectStatus) => value === 'Completed' ? '#E8F5EC' : value === 'In Progress' ? '#FFF1E5' : '#EAF0F7';

  return (
    <View style={styles.page}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={showForm
            ? () => { setShowForm(false); resetForm(); }
            : selectedProject
              ? () => setSelectedProject(null)
              : onBack}
          accessibilityRole="button"
          accessibilityLabel={showForm ? 'Return to project list' : selectedProject ? 'Return to project list' : 'Return to Home'}
        >
          <Text style={styles.back}>{showForm || selectedProject ? '← Back to Projects' : '← Back to Home'}</Text>
        </Pressable>
        <Text style={styles.heading}>{showForm ? (editingId ? 'Edit Project' : 'Post a Project') : selectedProject ? 'Project Details' : 'Community Projects'}</Text>
        <Text style={styles.subheading}>{showForm ? 'Share an initiative with your community.' : selectedProject ? 'Learn more about this community initiative.' : 'Discover initiatives and make a difference together.'}</Text>
      </View>

      {showForm ? (
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Project title *</Text>
          <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="e.g. Tembisa Community Garden" />
          <Text style={styles.label}>Category *</Text>
          <View style={styles.chips}>
            {CATEGORIES.map((item) => (
              <Pressable key={item} style={[styles.chip, category === item && styles.chipSelected]} onPress={() => setCategory(item)}>
                <Text style={[styles.chipText, category === item && styles.chipTextSelected]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Description *</Text>
          <TextInput style={[styles.input, styles.multiline]} value={description} onChangeText={setDescription} placeholder="Explain the purpose of the project and how people can participate." multiline />
          <Text style={styles.label}>Location *</Text>
          <TextInput style={styles.input} value={location} onChangeText={setLocation} placeholder="e.g. Tembisa, Gauteng" />
          <Text style={styles.label}>Organiser contact number *</Text>
          <TextInput style={styles.input} value={contactPhone} onChangeText={setContactPhone} placeholder="Contact number" keyboardType="phone-pad" />
          <Text style={styles.label}>Project status</Text>
          <View style={styles.chips}>
            {STATUSES.map((item) => (
              <Pressable key={item} style={[styles.chip, status === item && styles.chipSelected]} onPress={() => setStatus(item)}>
                <Text style={[styles.chipText, status === item && styles.chipTextSelected]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.imageButton} onPress={chooseImage}>
            <Text style={styles.imageButtonText}>{imageUri || existingImageUrl ? 'Change Project Photo' : '＋ Add Project Photo'}</Text>
          </Pressable>
          {(imageUri || existingImageUrl) ? <Image source={{ uri: imageUri || existingImageUrl }} style={styles.preview} /> : null}
          <Pressable style={[styles.primaryButton, saving && styles.disabled]} onPress={saveProject} disabled={saving}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{editingId ? 'Save Changes' : 'Publish Project'}</Text>}
          </Pressable>
          <Text style={styles.note}>Your project will be visible to everyone. You can edit or delete only projects you posted.</Text>
        </ScrollView>
      ) : selectedProject ? (
        <ScrollView contentContainerStyle={styles.details} showsVerticalScrollIndicator={false}>
          {selectedProject.imageUrl ? (
            <Image source={{ uri: selectedProject.imageUrl }} style={styles.detailImage} />
          ) : (
            <View style={styles.detailImagePlaceholder}>
              <View style={styles.placeholderAccent} />
              <Text style={styles.placeholderHandshake}>🤝</Text>
              <Text style={styles.detailPlaceholderBrand}>eKasi Connect</Text>
              <Text style={styles.detailPlaceholderTagline}>Empowering Our Communities</Text>
              <Text style={styles.detailPlaceholderMessage}>Community Project</Text>
            </View>
          )}
          <View style={styles.detailCard}>
            <View style={styles.cardTop}>
              <Text style={styles.category}>{selectedProject.category}</Text>
              <Text style={[styles.status, { color: statusColor(selectedProject.status) }]}>{selectedProject.status}</Text>
            </View>
            <Text style={styles.detailTitle}>{selectedProject.title}</Text>
            <Text style={styles.meta}>📍 {selectedProject.location}</Text>
            <Text style={styles.detailSectionTitle}>About this project</Text>
            <Text style={styles.detailDescription}>{selectedProject.description}</Text>
            <Text style={styles.detailSectionTitle}>Organiser</Text>
            <Text style={styles.organiser}>{selectedProject.ownerName}</Text>
            <Text style={styles.meta}>☎ {selectedProject.contactPhone}</Text>
            <Pressable
              style={styles.primaryButton}
              onPress={() => {
                if (!selectedProject.contactPhone.trim()) {
                  Alert.alert('Contact unavailable', 'The organiser has not provided a contact number.');
                  return;
                }
                void Linking.openURL(`tel:${selectedProject.contactPhone}`).catch(() => {
                  Alert.alert('Unable to call', 'Your device could not open the phone app.');
                });
              }}
            >
              <Text style={styles.primaryText}>☎ Contact Organiser</Text>
            </Pressable>
            {selectedProject.ownerUid === auth.currentUser?.uid ? (
              <View style={styles.ownerActions}>
                <Pressable style={styles.editButton} onPress={() => { startEdit(selectedProject); setSelectedProject(null); }}>
                  <Text style={styles.editText}>Edit Project</Text>
                </Pressable>
                <Pressable style={styles.deleteButton} onPress={() => removeProject(selectedProject)}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      ) : (
        <>
          <View style={styles.actions}>
            <TextInput style={styles.search} value={search} onChangeText={setSearch} placeholder="Search projects, categories or areas" />
            <Pressable style={styles.primaryButtonSmall} onPress={startNewProject}><Text style={styles.primaryText}>＋ Post Project</Text></Pressable>
          </View>
          <View style={styles.filterRow}>
            <Pressable style={[styles.filter, !myProjectsOnly && styles.filterActive]} onPress={() => setMyProjectsOnly(false)}><Text style={[styles.filterText, !myProjectsOnly && styles.filterTextActive]}>All Projects</Text></Pressable>
            <Pressable style={[styles.filter, myProjectsOnly && styles.filterActive]} onPress={() => setMyProjectsOnly(true)}><Text style={[styles.filterText, myProjectsOnly && styles.filterTextActive]}>My Projects</Text></Pressable>
            <Pressable onPress={loadProjects}><Text style={styles.refresh}>↻ Refresh</Text></Pressable>
          </View>

          {/* Category filter: users can swipe sideways to see every category. */}
          <View style={styles.filterSection}>
            <Text style={styles.filterLabel}>Filter by category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterOptions}>
              {['All Categories', ...CATEGORIES].map((item) => (
                <Pressable
                  key={item}
                  style={[styles.optionChip, categoryFilter === item && styles.optionChipSelected]}
                  onPress={() => setCategoryFilter(item)}
                >
                  <Text style={[styles.optionChipText, categoryFilter === item && styles.optionChipTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* Status filter: combines with category and text search. */}
          <View style={styles.filterSection}>
            <Text style={styles.filterLabel}>Filter by status</Text>
            <View style={styles.filterOptions}>
              {(['All Statuses', ...STATUSES] as string[]).map((item) => (
                <Pressable
                  key={item}
                  style={[styles.optionChip, statusFilter === item && styles.optionChipSelected]}
                  onPress={() => setStatusFilter(item)}
                >
                  <Text style={[styles.optionChipText, statusFilter === item && styles.optionChipTextSelected]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {(categoryFilter !== 'All Categories' || statusFilter !== 'All Statuses') ? (
            <Pressable
              style={styles.clearFiltersButton}
              onPress={() => { setCategoryFilter('All Categories'); setStatusFilter('All Statuses'); }}
            >
              <Text style={styles.clearFiltersText}>Clear category and status filters</Text>
            </Pressable>
          ) : null}
          {loading ? <ActivityIndicator style={{ marginTop: 30 }} size="large" color={ORANGE} /> : (
            <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
              {visibleProjects.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={styles.emptyIcon}>🤝</Text>
                  <Text style={styles.emptyTitle}>No projects found</Text>
                  <Text style={styles.emptyText}>Be the first to share a community initiative.</Text>
                  <Pressable style={styles.primaryButton} onPress={startNewProject}><Text style={styles.primaryText}>Post the First Project</Text></Pressable>
                </View>
              ) : visibleProjects.map((project) => (
                <View key={project.id} style={styles.card}>
                  {/* Every card keeps the same image area, even when no photo was uploaded. */}
                  {project.imageUrl ? (
                    <Image source={{ uri: project.imageUrl }} style={styles.projectImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.projectImagePlaceholder}>
                      <View style={styles.placeholderAccent} />
                      <Text style={styles.placeholderIcon}>🤝</Text>
                      <Text style={styles.placeholderBrand}>eKasi Connect</Text>
                      <Text style={styles.placeholderTagline}>Empowering Our Communities</Text>
                      <Text style={styles.placeholderText}>Community Project</Text>
                    </View>
                  )}
                  <View style={styles.cardBody}>
                    <View style={styles.cardTop}>
                      <Text style={styles.category}>{project.category}</Text>
                      <View style={[styles.statusBadge, { backgroundColor: statusBackground(project.status) }]}>
                        <Text style={[styles.status, { color: statusColor(project.status) }]}>{project.status}</Text>
                      </View>
                    </View>
                    <Text style={styles.projectTitle}>{project.title}</Text>
                    <Text style={styles.meta}>📍 {project.location}</Text>
                    <Text style={styles.description} numberOfLines={4}>{project.description}</Text>
                    <Text style={styles.organiser}>Organised by {project.ownerName}</Text>
                    <Text style={styles.meta}>☎ {project.contactPhone}</Text>
                    <Pressable style={styles.viewDetailsButton} onPress={() => setSelectedProject(project)}>
                      <Text style={styles.viewDetailsText}>View Project Details →</Text>
                    </Pressable>
                    {project.ownerUid === auth.currentUser?.uid ? (
                      <View style={styles.ownerActions}>
                        <Pressable style={styles.editButton} onPress={() => startEdit(project)}><Text style={styles.editText}>Edit</Text></Pressable>
                        <Pressable style={styles.deleteButton} onPress={() => removeProject(project)}><Text style={styles.deleteText}>Delete</Text></Pressable>
                      </View>
                    ) : null}
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F6F9' },
  header: { backgroundColor: NAVY_BLUE, paddingHorizontal: 20, paddingTop: 42, paddingBottom: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  backButton: { alignSelf: 'flex-start', backgroundColor: '#174875', borderRadius: 9, paddingHorizontal: 13, paddingVertical: 9, marginBottom: 14 },
  back: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  heading: { color: '#FFFFFF', fontSize: 23, fontWeight: '800' },
  subheading: { color: '#E5EDF7', fontSize: 13, marginTop: 6 },
  actions: { paddingHorizontal: 16, paddingTop: 16, gap: 10 },
  search: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, borderWidth: 1, borderColor: '#E1E5EA' },
  primaryButtonSmall: { backgroundColor: ORANGE, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryButton: { backgroundColor: ORANGE, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 12 },
  primaryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  disabled: { opacity: 0.6 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  filter: { borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: '#FFFFFF' },
  filterActive: { backgroundColor: NAVY_BLUE },
  filterText: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  filterSection: { paddingHorizontal: 16, paddingBottom: 8 },
  filterLabel: { color: NAVY_BLUE, fontSize: 12, fontWeight: '800', marginBottom: 7 },
  filterOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  optionChip: { borderWidth: 1, borderColor: '#D7DEE8', borderRadius: 16, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  optionChipSelected: { backgroundColor: NAVY_BLUE, borderColor: NAVY_BLUE },
  optionChipText: { color: NAVY_BLUE, fontSize: 11, fontWeight: '700' },
  optionChipTextSelected: { color: '#FFFFFF' },
  clearFiltersButton: { alignSelf: 'flex-start', marginHorizontal: 16, marginBottom: 8, paddingVertical: 5 },
  clearFiltersText: { color: '#B42318', fontSize: 12, fontWeight: '700' },
  refresh: { color: NAVY_BLUE, fontWeight: '700', fontSize: 12, paddingHorizontal: 5 },
  list: { padding: 16, paddingTop: 2, paddingBottom: 35 },
  details: { padding: 16, paddingBottom: 35 },
  detailImage: { width: '100%', height: 230, borderRadius: 16, backgroundColor: '#E8EDF3' },
  detailImagePlaceholder: { width: '100%', height: 230, borderRadius: 16, backgroundColor: NAVY_BLUE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  placeholderAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 7, backgroundColor: ORANGE },
  placeholderHandshake: { fontSize: 43, marginBottom: 7 },
  detailPlaceholderBrand: { color: '#FFFFFF', fontSize: 23, fontWeight: '900', letterSpacing: 0.4 },
  detailPlaceholderTagline: { color: '#FFFFFF', fontSize: 11, marginTop: 5, opacity: 0.9 },
  detailPlaceholderMessage: { color: ORANGE, fontSize: 12, fontWeight: '800', marginTop: 16, textTransform: 'uppercase', letterSpacing: 1 },
  detailCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, marginTop: 14, elevation: 2 },
  detailTitle: { color: NAVY_BLUE, fontSize: 23, fontWeight: '800', marginTop: 10 },
  detailSectionTitle: { color: NAVY_BLUE, fontSize: 15, fontWeight: '800', marginTop: 20, marginBottom: 7 },
  detailDescription: { color: '#3E4652', fontSize: 14, lineHeight: 22 },
  viewDetailsButton: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 8 },
  viewDetailsText: { color: NAVY_BLUE, fontSize: 13, fontWeight: '800' },
  empty: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 25, alignItems: 'center', marginTop: 20 },
  emptyIcon: { fontSize: 36, marginBottom: 8 },
  emptyTitle: { color: NAVY_BLUE, fontSize: 18, fontWeight: '800' },
  emptyText: { color: '#687386', textAlign: 'center', marginTop: 7, lineHeight: 19 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden', marginBottom: 17, elevation: 3, shadowColor: '#001A36', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  projectImage: { width: '100%', height: 190, backgroundColor: '#E8EDF3' },
  projectImagePlaceholder: { width: '100%', height: 190, backgroundColor: NAVY_BLUE, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  placeholderIcon: { fontSize: 36, marginBottom: 5 },
  placeholderBrand: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', letterSpacing: 0.4 },
  placeholderTagline: { color: '#FFFFFF', fontSize: 10, marginTop: 4, opacity: 0.9 },
  placeholderText: { color: ORANGE, fontSize: 11, fontWeight: '900', marginTop: 13, textTransform: 'uppercase', letterSpacing: 1 },
  cardBody: { padding: 17 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  statusBadge: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5 },
  category: { color: ORANGE, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' },
  status: { fontSize: 11, fontWeight: '800' },
  projectTitle: { color: NAVY_BLUE, fontSize: 19, fontWeight: '800', marginTop: 10, lineHeight: 25 },
  meta: { color: '#657184', fontSize: 12, marginTop: 8, lineHeight: 17 },
  description: { color: '#3E4652', fontSize: 13, lineHeight: 21, marginTop: 11 },
  organiser: { color: NAVY_BLUE, fontSize: 12, fontWeight: '700', marginTop: 12 },
  ownerActions: { flexDirection: 'row', gap: 10, marginTop: 13 },
  editButton: { backgroundColor: '#EAF0F7', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 18 },
  editText: { color: NAVY_BLUE, fontWeight: '800' },
  deleteButton: { backgroundColor: '#FFF0ED', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 18 },
  deleteText: { color: '#B42318', fontWeight: '800' },
  form: { padding: 18, paddingBottom: 40 },
  label: { color: NAVY_BLUE, fontSize: 13, fontWeight: '800', marginTop: 13, marginBottom: 7 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#DCE2EA', borderRadius: 11, paddingHorizontal: 13, paddingVertical: 12, color: '#1F2937' },
  multiline: { minHeight: 105, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderWidth: 1, borderColor: '#D7DEE8', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: '#FFFFFF' },
  chipSelected: { backgroundColor: NAVY_BLUE, borderColor: NAVY_BLUE },
  chipText: { color: NAVY_BLUE, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: '#FFFFFF' },
  imageButton: { borderWidth: 1, borderColor: ORANGE, borderStyle: 'dashed', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 18 },
  imageButtonText: { color: NAVY_BLUE, fontWeight: '800' },
  preview: { width: '100%', height: 180, borderRadius: 12, marginTop: 12 },
  note: { color: '#687386', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 12 },
});
